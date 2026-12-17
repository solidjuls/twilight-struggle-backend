import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { RatingService } from '../rating/rating.service';
import {
  GameDto,
  GameListResponse,
  GameFilterDto,
  GameRatingDto,
  SubmitGameDto,
  RecreateGameDto,
} from './dto/game.dto';
import { PrismaClient } from '@prisma/client';
import { ShrkbotService } from 'src/shrkbot/shrkbot.service';
import { TaskQueueService } from 'src/task-queue/task-queue.service';
import { ConfigService } from '@nestjs/config';
import { EmailService, SMTPConfig } from 'src/email/email.service';

const FRIENDLY_GAME = 47

@Injectable()
export class GamesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly ratingService: RatingService,
    private readonly shrkbotService: ShrkbotService,
    private readonly taskQueueService: TaskQueueService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  private async createPrismaFilter(filter: GameFilterDto): Promise<any> {
    const prismaFilter: any = {};

    if (filter.id) {
      prismaFilter.id = filter.id;
    }

    if (filter.userFilter && filter.userFilter.length > 0) {
      if (filter.userFilter.length === 1) {
        // Single user: return all games for that user
        prismaFilter.OR = [
          { usa_player_id: BigInt(filter.userFilter[0]) },
          { ussr_player_id: BigInt(filter.userFilter[0]) },
        ];
      } else if (filter.userFilter.length === 2) {
        // Two users: return games played between these 2 users
        const [user1, user2] = filter.userFilter.map(id => BigInt(id));
        prismaFilter.OR = [
          { usa_player_id: user1, ussr_player_id: user2 },
          { usa_player_id: user2, ussr_player_id: user1 },
        ];
      } else {
        // More than 2 users: return all games where any of these users played
        prismaFilter.OR = [
          { usa_player_id: { in: filter.userFilter.map(id => BigInt(id)) } },
          { ussr_player_id: { in: filter.userFilter.map(id => BigInt(id)) } },
        ];
      }
    }

    if (filter.toFilter && filter.toFilter.length > 0) {
      // Include child tournament IDs (subtournaments) - 1 level only
      const childTournaments = await this.databaseService.tournaments.findMany({
        where: {
          parent_id: { in: filter.toFilter },
        },
        select: {
          id: true,
        },
      });
      const childIds = childTournaments.map(t => t.id);
      const allTournamentIds = [...filter.toFilter, ...childIds];
      prismaFilter.tournament_id = { in: allTournamentIds };
    }

    if (filter.video === true) {
      prismaFilter.video1 = { not: null };
    }

    return prismaFilter;
  }

  private async getGamesWithRatingDifference(gamesWithRatingRelated: any[]): Promise<GameDto[]> {
    return await Promise.all(
      gamesWithRatingRelated.map(async (game: any) => {
        const ratingsUSA: GameRatingDto = {
          rating: game.ratingHistoryUSA,
          previousRating: game.usa_previous_rating,
        };

        const ratingsUSSR: GameRatingDto = {
          rating: game.ratingHistoryUSSR,
          previousRating: game.ussr_previous_rating,
        };

        const usaRatingDifference = ratingsUSA.rating - ratingsUSA.previousRating;
        const ussrRatingDifference = ratingsUSSR.rating - ratingsUSSR.previousRating;

        return {
          id: game.id.toString(),
          usaPlayerId: game.usa_player_id.toString(),
          ussrPlayerId: game.ussr_player_id.toString(),
          usaRatingDifference,
          ussrRatingDifference,
          tournamentName: game.tournaments?.tournament_name || 'Unknown',
          tournamentId: game.tournaments?.id?.toString() || '',
          game_code: game.game_code,
          reported_at: game.game_date,
          gameWinner: game.game_winner,
          endTurn: game.end_turn ? Number(game.end_turn) : null,
          endMode: game.end_mode,
          gameDate: game.game_date,
          video1: game.video1,
          videoURL: game.video1 || '',
          reporter_id: game.reporter_id?.toString() || null,
          usaCountryCode: game.users_game_results_usa_player_idTousers?.countries?.tld_code || '',
          ussrCountryCode: game.users_game_results_ussr_player_idTousers?.countries?.tld_code || '',
          usaPlayer: `${game.users_game_results_usa_player_idTousers?.first_name || ''} ${game.users_game_results_usa_player_idTousers?.last_name || ''}`.trim(),
          ussrPlayer: `${game.users_game_results_ussr_player_idTousers?.first_name || ''} ${game.users_game_results_ussr_player_idTousers?.last_name || ''}`.trim(),
          ratingsUSA,
          ratingsUSSR,
        };
      }),
    );
  }

  async getGamesWithRatings(
    filter: GameFilterDto,
    page: number,
    pageSize: number,
  ): Promise<GameListResponse> {
    pageSize = pageSize || 20;
    const skip = (page - 1) * pageSize;

    const prismaFilter = await this.createPrismaFilter(filter);

    const totalRows = await this.databaseService.game_results.count({
      where: prismaFilter,
    });

    const games = await this.databaseService.game_results.findMany({
      select: {
        id: true,
        usa_player_id: true,
        ussr_player_id: true,
        end_mode: true,
        end_turn: true,
        game_code: true,
        game_date: true,
        video1: true,
        game_winner: true,
        usa_previous_rating: true,
        ussr_previous_rating: true,
        reporter_id: true,
        ratings_history: {
          select: {
            rating: true,
            player_id: true,
          },
        },
        tournaments: {
          select: {
            tournament_name: true,
            id: true,
            parent_id: true,
            parent: {
              select: {
                tournament_name: true,
              },
            },
          },
        },
        users_game_results_usa_player_idTousers: {
          select: {
            first_name: true,
            last_name: true,
            countries: {
              select: {
                tld_code: true,
              },
            },
          },
        },
        users_game_results_ussr_player_idTousers: {
          select: {
            first_name: true,
            last_name: true,
            countries: {
              select: {
                tld_code: true,
              },
            },
          },
        },
      },
      where: prismaFilter,
      skip,
      take: pageSize,
      orderBy: [
        {
          game_date: 'desc',
        },
      ],
    });

    const normalizedGames = games.map((game: any) => {
      let ratingHistoryUSA = 0;
      let ratingHistoryUSSR = 0;

      game.ratings_history.forEach(({ rating, player_id }) => {
        if (player_id === game.usa_player_id) {
          ratingHistoryUSA = rating;
        } else if (player_id === game.ussr_player_id) {
          ratingHistoryUSSR = rating;
        }
      });

      const tournamentName =
        game.tournaments?.parent_id != null && game.tournaments?.parent
          ? game.tournaments.parent.tournament_name + ' Playoffs'
          : game.tournaments?.tournament_name;

      return {
        ...game,
        tournaments: {
          id: game.tournaments?.id,
          tournament_name: tournamentName,
        },
        ratingHistoryUSA,
        ratingHistoryUSSR,
      };
    });

    const results = await this.getGamesWithRatingDifference(normalizedGames);

    return {
      results,
      totalRows,
    };
  }

  async getGameByUsers(idPlayer1: bigint, idPlayer2: bigint, tId: number) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const childTournaments = await this.databaseService.tournaments.findMany({
      where: { parent_id: tId },
      select: { id: true },
    });
    const allTournamentIds = [tId, ...childTournaments.map(t => t.id)];

    const games = await this.databaseService.game_results.findMany({
      select: {
        id: true,
        game_winner: true,
        usa_player_id: true,
        ussr_player_id: true
      },
      where: {
        tournament_id: { in: allTournamentIds },
        game_date: {
          gte: thirtyDaysAgo
        },
        OR: [
          {
            AND: [
              { usa_player_id: idPlayer1 },
              { ussr_player_id: idPlayer2 }
            ]
          },
          {
            AND: [
              { usa_player_id: idPlayer2 },
              { ussr_player_id: idPlayer1 }
            ]
          }
        ]
      }
    })
    return games
  }

  async getGameById(id: string) {
    const game = await this.databaseService.game_results.findFirst({
      select: {
        created_at: true,
        updated_at: true,
        reported_at: true,
        game_code: true,
        end_turn: true,
        end_mode: true,
        video1: true,
        usa_player_id: true,
        ussr_player_id: true,
        game_winner: true,
        tournament_id: true,
        id: true,
        tournaments: {
          select: {
            id: true,
          },
        },
      },
      where: {
        id: BigInt(id),
      },
    });

    if (!game) {
      return null;
    }

    return {
      ...game,
      id: game.id.toString(),
      usa_player_id: game.usa_player_id.toString(),
      ussr_player_id: game.ussr_player_id.toString(),
    };
  }

  async submitGame(data: SubmitGameDto): Promise<any> {
    try {
      const dateNow = new Date(Date.now());
      dateNow.setMilliseconds(0);

      const existingGame = await this.databaseService.game_results.findFirst({
        where: {
          usa_player_id: BigInt(data.usaPlayerId),
          ussr_player_id: BigInt(data.ussrPlayerId),
          tournament_id: Number(data.tournamentId),
          ...(data.gameCode ? { game_code: data.gameCode } : {}),
          game_date: dateNow,
        },
      });

      if (existingGame) {
        const existingParsed = JSON.stringify(existingGame, (_key, value) =>
          typeof value === 'bigint' ? value.toString() : value,
        );
        return JSON.parse(existingParsed);
      }

      const { newUsaRating, newUssrRating, usaRating, ussrRating } =
        await this.ratingService.calculateRating({
          usaPlayerId: BigInt(data.usaPlayerId),
          ussrPlayerId: BigInt(data.ussrPlayerId),
          gameWinner: data.gameWinner,
          tournamentId: data.tournamentId,
        });

      const newGame = {
        created_at: dateNow,
        updated_at: dateNow,
        usa_player_id: BigInt(data.usaPlayerId),
        ussr_player_id: BigInt(data.ussrPlayerId),
        usa_previous_rating: usaRating,
        ussr_previous_rating: ussrRating,
        tournament_id: Number(data.tournamentId),
        game_code: data.gameCode,
        reported_at: dateNow,
        game_winner: data.gameWinner,
        end_turn: Number(data.endTurn),
        end_mode: data.endMode,
        game_date: dateNow,
        video1: data.video1 || null,
        reporter_id: BigInt(data.usaPlayerId),
      };

      const result = await this.databaseService.game_results.create({
        data: {
          ...newGame,
          ratings_history: {
            create: [
              {
                player_id: BigInt(data.usaPlayerId),
                rating: newUsaRating,
                game_code: data.gameCode,
                created_at: dateNow,
                updated_at: dateNow,
              },
              {
                player_id: BigInt(data.ussrPlayerId),
                rating: newUssrRating,
                game_code: data.gameCode,
                created_at: dateNow,
                updated_at: dateNow,
              },
            ],
          },
        },
      });

      await this.shrkbotService.syncGame(result.id);

      // TODO: Restore when Cloud Tasks are fully tested
      // await this.taskQueueService.enqueueDiscordTask({
      //   type: 'sync-game',
      //   gameId: result.id.toString(),
      // });
      // await this.enqueueGameSubmittedEmail(data, result);

      // Convert BigInt to string for JSON serialization
      const resultParsed = JSON.stringify(result, (_key, value) =>
        typeof value === 'bigint' ? value.toString() : value,
      );

      return JSON.parse(resultParsed);
    } catch (error) {
      console.error('Error submitting game:', error);
      throw error;
    }
  }

  private async enqueueGameSubmittedEmail(data: SubmitGameDto, result: any): Promise<void> {
    try {
      const tournamentId = Number(data.tournamentId);

      const [tournament, admins, usaPlayer, ussrPlayer] = await Promise.all([
        this.databaseService.tournaments.findUnique({
          where: { id: tournamentId },
          select: { tournament_name: true },
        }),
        this.databaseService.tournament_admins.findMany({
          where: { tournamentId },
          select: { users: { select: { email: true } } },
        }),
        this.databaseService.users.findUnique({
          where: { id: BigInt(data.usaPlayerId) },
          select: { first_name: true, last_name: true },
        }),
        this.databaseService.users.findUnique({
          where: { id: BigInt(data.ussrPlayerId) },
          select: { first_name: true, last_name: true },
        }),
      ]);

      const adminEmails = admins
        .map(a => a.users?.email)
        .filter((e): e is string => !!e);

      if (adminEmails.length === 0) return;

      const usaName = `${usaPlayer?.first_name || ''} ${usaPlayer?.last_name || ''}`.trim();
      const ussrName = `${ussrPlayer?.first_name || ''} ${ussrPlayer?.last_name || ''}`.trim();
      const tournamentName = tournament?.tournament_name || 'Unknown Tournament';

      const html = this.emailService.gameSubmittedBodyEmail(
        data.gameCode,
        tournamentName,
        usaName,
        ussrName,
        data.gameWinner,
        new Date().toISOString().slice(0, 10),
      );

      await this.taskQueueService.enqueueEmailTask({
        type: 'game-submitted',
        to: adminEmails,
        subject: `Game ${data.gameCode} reported — ${tournamentName}`,
        html,
        gameCode: data.gameCode,
        usaPlayerId: data.usaPlayerId,
        ussrPlayerId: data.ussrPlayerId,
      });
    } catch (error) {
      console.error('Failed to enqueue game-submitted email:', error);
    }
  }

  async getTournamentIdForGame(gameId: bigint): Promise<number | null> {
    const game = await this.databaseService.game_results.findUnique({
      where: { id: gameId },
      select: { tournament_id: true },
    });

    if (!game) {
      throw new NotFoundException(`Game ${gameId} does not exist`);
    }

    return game.tournament_id;
  }

  async resyncGame(gameId: bigint): Promise<void> {
    await this.shrkbotService.pushGame(gameId);
  }

  async recreateGame(data: RecreateGameDto, userRole: number, userEmail: string): Promise<any> {
    if (data.insert) {
      // Insert operation: no oldId needed, creating a new game at a specific point in time
      if (!data.gameDate) {
        throw new Error('gameDate is required for insert operation');
      }
      return this.startRecreatingRatings(data, userRole, userEmail);
    }

    if (!data.oldId) {
      // If no oldId and not insert, treat as new game submission
      const result = await this.submitGame({
        gameWinner: data.gameWinner,
        gameCode: data.gameCode,
        tournamentId: data.tournamentId,
        usaPlayerId: data.usaPlayerId,
        ussrPlayerId: data.ussrPlayerId,
        endTurn: data.endTurn,
        endMode: data.endMode,
        video1: data.video1,
      });
      return result;
    }

    if (data.op === 'delete') {
      return this.deleteGameRecreateRatings(data, userRole, userEmail);
    }

    return this.startRecreatingRatings(data, userRole, userEmail);
  }

  private tournamentRequiresRecreation(oldTournamentId: number, newTournamentId: number) {
    if (oldTournamentId !== newTournamentId && (oldTournamentId === FRIENDLY_GAME || newTournamentId === FRIENDLY_GAME)) {
      return true
    }

    return false
  }

  private async startRecreatingRatings(input: RecreateGameDto, role: number, emailReporter: string): Promise<any> {
    try {
      await this.databaseService.$transaction(
        async (prismaTransaction) => {
          const dateNow = new Date(Date.now());
          const isInsert = input.insert === true;
          const gameDate = input.gameDate ? new Date(input.gameDate) : null;

          // Get the old game data (only needed for non-insert operations)
          let oldGameDate = null;
          if (!isInsert) {
            oldGameDate = await this.getGameByGameId(input.oldId, prismaTransaction);

            if (!oldGameDate) {
              throw new Error('Old game id is wrong');
            }

            // Add to log table
            await this.addGameToLogTable(prismaTransaction, oldGameDate, emailReporter);
          }

          // Check if only metadata changed (no rating recalculation needed) - only for non-insert operations
          if (
            !isInsert &&
            oldGameDate.usa_player_id.toString() === input.usaPlayerId &&
            oldGameDate.ussr_player_id.toString() === input.ussrPlayerId &&
            oldGameDate.game_winner === input.gameWinner &&
            !this.tournamentRequiresRecreation(oldGameDate.tournament_id, Number(input.tournamentId))
          ) {
            // Only update metadata
            await prismaTransaction.game_results.update({
              data: {
                updated_at: dateNow,
                game_code: input.gameCode,
                end_turn: Number(input.endTurn),
                end_mode: input.endMode,
                video1: input.video1 || null,
                reporter_id: BigInt(input.usaPlayerId),
                tournament_id: Number(input.tournamentId),
              },
              where: {
                id: Number(input.oldId),
              },
            });
            console.log('updated instead of recreated');
            return { success: true };
          }

          console.log('start recreating.....');

          // Determine the reference date and ordering field for fetching affected games
          // For insert: use game_date to get correct chronological position
          // For update/delete: use created_at (existing behavior)
          const referenceDate = isInsert && gameDate ? gameDate : new Date(oldGameDate?.created_at as Date);

          // Get all games affected
          const allGamesAffected = await prismaTransaction.game_results.findMany({
            select: {
              id: true,
              created_at: true,
              game_date: true,
              usa_player_id: true,
              ussr_player_id: true,
              game_winner: true,
              game_code: true,
              tournament_id: true,
            },
            where: isInsert
              ? { game_date: { gte: referenceDate } }
              : { created_at: { gte: referenceDate } },
            orderBy: isInsert
              ? [{ game_date: 'asc' }]
              : [{ created_at: 'asc' }],
          });

          // For insert operation, add the new game as a virtual entry in the correct chronological position
          // The game will be created during the rating recreation loop
          if (isInsert && gameDate) {
            const newGameEntry = {
              id: null, // Will be created during the loop
              created_at: gameDate,
              game_date: gameDate,
              usa_player_id: BigInt(input.usaPlayerId),
              ussr_player_id: BigInt(input.ussrPlayerId),
              game_winner: input.gameWinner,
              game_code: input.gameCode,
              tournament_id: Number(input.tournamentId),
            };

            // Find the correct position to insert (ordered by game_date)
            const insertIndex = allGamesAffected.findIndex(g => g.game_date > gameDate);
            if (insertIndex === -1) {
              allGamesAffected.push(newGameEntry);
            } else {
              allGamesAffected.splice(insertIndex, 0, newGameEntry);
            }
          }

          // Delete all rating history for affected games (excluding the new game which doesn't exist yet)
          const ids = allGamesAffected.filter(game => game.id !== null).map((game) => game.id);
          const deletedMany = await prismaTransaction.ratings_history.deleteMany({
            where: {
              game_result_id: {
                in: ids,
              },
            },
          });

          // Recreate ratings for all affected games
          for (const game of allGamesAffected) {
            if (game.id === null) {
              // This is the new game to be inserted - create it and calculate its rating
              console.log('Inserting new game with gameDate:', gameDate, 'from input.gameDate:', input.gameDate);
              const { usaRating, ussrRating } = await this.ratingService.calculateRating({
                usaPlayerId: BigInt(input.usaPlayerId),
                ussrPlayerId: BigInt(input.ussrPlayerId),
                gameWinner: input.gameWinner,
                tournamentId: input.tournamentId,
                prismaTransaction,
              });

              const newGame = await prismaTransaction.game_results.create({
                data: {
                  created_at: gameDate!,
                  updated_at: dateNow,
                  usa_player_id: BigInt(input.usaPlayerId),
                  ussr_player_id: BigInt(input.ussrPlayerId),
                  usa_previous_rating: usaRating,
                  ussr_previous_rating: ussrRating,
                  tournament_id: Number(input.tournamentId),
                  game_code: input.gameCode,
                  reported_at: dateNow,
                  game_winner: input.gameWinner,
                  end_turn: Number(input.endTurn),
                  end_mode: input.endMode,
                  game_date: gameDate!,
                  video1: input.video1 || null,
                  reporter_id: BigInt(input.usaPlayerId),
                },
              });
              console.log('new game inserted with id:', newGame.id.toString(), 'game_date:', newGame.game_date);

              // Create rating history for the new game
              await prismaTransaction.ratings_history.createMany({
                data: [
                  {
                    player_id: BigInt(input.usaPlayerId),
                    rating: usaRating,
                    game_code: input.gameCode,
                    created_at: gameDate!,
                    updated_at: dateNow,
                    game_result_id: newGame.id,
                    total_games: 0,
                    friendly_games: 0,
                    usa_victories: 0,
                    usa_losses: 0,
                    usa_ties: 0,
                    ussr_victories: 0,
                    ussr_losses: 0,
                    ussr_ties: 0,
                  },
                  {
                    player_id: BigInt(input.ussrPlayerId),
                    rating: ussrRating,
                    game_code: input.gameCode,
                    created_at: gameDate!,
                    updated_at: dateNow,
                    game_result_id: newGame.id,
                    total_games: 0,
                    friendly_games: 0,
                    usa_victories: 0,
                    usa_losses: 0,
                    usa_ties: 0,
                    ussr_victories: 0,
                    ussr_losses: 0,
                    ussr_ties: 0,
                  },
                ],
              });

              console.log('new game inserted with id:', newGame.id.toString());
            } else if (game.id.toString() === input.oldId && !isInsert) {
              // Update the original game with new data and recalculate its rating
              const { usaRating, ussrRating } = await this.createNewRating({
                usaPlayerId: BigInt(input.usaPlayerId),
                ussrPlayerId: BigInt(input.ussrPlayerId),
                gameWinner: input.gameWinner,
                createdAt: game.created_at,
                updatedAt: dateNow,
                gameId: game.id,
                gameType: input.tournamentId,
                prismaTransaction,
              });

              // Update the game with new data
              await prismaTransaction.game_results.update({
                data: {
                  updated_at: dateNow,
                  usa_player_id: BigInt(input.usaPlayerId),
                  ussr_player_id: BigInt(input.ussrPlayerId),
                  usa_previous_rating: usaRating,
                  ussr_previous_rating: ussrRating,
                  tournament_id: Number(input.tournamentId),
                  game_code: input.gameCode,
                  game_winner: input.gameWinner,
                  end_turn: Number(input.endTurn),
                  end_mode: input.endMode,
                  video1: input.video1 || null,
                  reporter_id: BigInt(input.usaPlayerId),
                },
                where: {
                  id: game.id,
                },
              });
              console.log('original game updated');
            } else {
              // Recalculate ratings for other affected games
              const { usaRating, ussrRating } = await this.createNewRating({
                usaPlayerId: BigInt(game.usa_player_id),
                ussrPlayerId: BigInt(game.ussr_player_id),
                gameWinner: game.game_winner as any,
                createdAt: game.created_at,
                updatedAt: dateNow,
                gameId: game.id,
                gameType: game.tournament_id?.toString() as string,
                prismaTransaction,
              });

              // Update previous ratings
              await prismaTransaction.game_results.update({
                data: {
                  usa_previous_rating: usaRating,
                  ussr_previous_rating: ussrRating,
                },
                where: {
                  id: game.id,
                },
              });
            }
          }
        },
        {
          maxWait: 500000, // 500 seconds
          timeout: 2000000, // 2000 seconds
        },
      );
    } catch (error) {
      console.error('Error recreating ratings:', error);
      throw error;
    }

    // Only past the catch is the transaction committed.
    await this.shrkbotService.syncGame(Number(input.oldId));

    // TODO: Restore when Cloud Tasks are fully tested
    // await this.taskQueueService.enqueueDiscordTask({
    //   type: 'sync-game',
    //   gameId: input.oldId?.toString(),
    // });

    return { success: true };
  }

  private async deleteGameRecreateRatings(input: RecreateGameDto, role: number, emailReporter: string): Promise<any> {
    try {
      await this.databaseService.$transaction(
        async (prismaTransaction) => {
          const dateNow = new Date(Date.now());

          // Get the old game data
          const oldGameDate = await this.getGameByGameId(input.oldId, prismaTransaction);

          if (!oldGameDate) {
            throw new Error('Old game id is wrong');
          }

          // Add to log table
          await this.addGameToLogTable(prismaTransaction, oldGameDate, emailReporter);
          console.log('oldGameDate', oldGameDate);

          // Update schedule table to unlink the game result
          await prismaTransaction.schedule.updateMany({
            where: {
              game_results_id: BigInt(input.oldId),
            },
            data: {
              game_results_id: null,
            },
          });

          // Delete ratings_history for the game being deleted
          await prismaTransaction.ratings_history.deleteMany({
            where: {
              game_result_id: BigInt(input.oldId),
            },
          });

          // Delete the game
          const gameDeleted = await prismaTransaction.game_results.delete({
            where: {
              id: Number(input.oldId),
            },
          });

          console.log("gameDeleted", gameDeleted);
          console.log('start recreating.....');

          // Get all games affected (created after or at the same time as the old game)
          const allGamesAffected = await prismaTransaction.game_results.findMany({
            select: {
              id: true,
              created_at: true,
              usa_player_id: true,
              ussr_player_id: true,
              game_winner: true,
              game_code: true,
              tournament_id: true,
            },
            where: {
              created_at: {
                gte: new Date(oldGameDate?.created_at as Date),
              },
            },
            orderBy: [
              {
                created_at: 'asc',
              },
            ],
          });

          console.log('allGamesAffected', allGamesAffected);

          // Delete all rating history for affected games
          const ids = allGamesAffected.map((game) => game.id);
          const deletedMany = await prismaTransaction.ratings_history.deleteMany({
            where: {
              game_result_id: {
                in: ids,
              },
            },
          });

          // Recreate ratings for all affected games
          for (const game of allGamesAffected) {
            if (game.id.toString() === input.oldId) {
              continue;
            } else {
              // Recalculate ratings for other affected games
              const { usaRating, ussrRating } = await this.createNewRating({
                usaPlayerId: BigInt(game.usa_player_id),
                ussrPlayerId: BigInt(game.ussr_player_id),
                gameWinner: game.game_winner as any,
                createdAt: game.created_at,
                updatedAt: dateNow,
                gameId: game.id,
                gameType: game.tournament_id?.toString() as string,
                prismaTransaction,
              });

              // Update previous ratings
              await prismaTransaction.game_results.update({
                data: {
                  usa_previous_rating: usaRating,
                  ussr_previous_rating: ussrRating,
                },
                where: {
                  id: game.id,
                },
              });
              console.log('affected game updated');
            }
          }
        },
        {
          maxWait: 500000, // 500 seconds
          timeout: 2000000, // 2000 seconds
        },
      );
    } catch (error) {
      console.error('Error recreating ratings:', error);
      throw error;
    }

    // Only past the catch is the transaction committed.
    await this.shrkbotService.deleteGame(Number(input.oldId));

    // TODO: Restore when Cloud Tasks are fully tested
    // await this.taskQueueService.enqueueDiscordTask({
    //   type: 'delete-game',
    //   gameId: input.oldId?.toString(),
    // });

    return { success: true };
  }

  private async getGameByGameId(gameId: string, prismaTransaction?: any): Promise<any> {
    const client = prismaTransaction || this.databaseService;

    return await client.game_results.findFirst({
      where: {
        id: Number(gameId),
      },
      include: {
        tournaments: {
          select: {
            id: true,
          },
        },
      },
    });
  }

  private async addGameToLogTable(prismaTransaction: any, input: any, emailReporter: string): Promise<void> {
    const logAdded = await prismaTransaction.game_results_modified_log.create({
      data: {
        gameId: input.id,
        created_at: new Date(Date.now()),
        updated_at: new Date(Date.now()),
        usa_player_id: BigInt(input.usa_player_id),
        ussr_player_id: BigInt(input.ussr_player_id),
        game_type: Number(input.tournaments?.id),
        game_code: input.game_code,
        reported_at: new Date(Date.now()),
        game_winner: input.game_winner,
        end_turn: Number(input.end_turn),
        end_mode: input.end_mode,
        game_date: new Date(Date.now()),
        video1: input.video1 || null,
        reporter_id: emailReporter,
      },
    });
    console.log('logAdded', logAdded);
  }

  private async createNewRating({
    usaPlayerId,
    ussrPlayerId,
    gameWinner,
    createdAt,
    updatedAt,
    gameId,
    gameType,
    prismaTransaction,
  }: {
    usaPlayerId: bigint;
    ussrPlayerId: bigint;
    gameWinner: string;
    createdAt: Date | null;
    updatedAt: Date | null;
    gameId: bigint;
    gameType: string;
    prismaTransaction: any;
  }): Promise<{ usaRating: number; ussrRating: number }> {
    // Calculate new ratings using the rating service
    const { newUsaRating, newUssrRating, usaRating, ussrRating } = await this.ratingService.calculateRating({
      usaPlayerId,
      ussrPlayerId,
      gameWinner: gameWinner as any,
      tournamentId: gameType,
      prismaTransaction,
    });

    // Create rating history entries
    await prismaTransaction.ratings_history.createMany({
      data: [
        {
          player_id: BigInt(usaPlayerId),
          rating: newUsaRating,
          game_code: 'recr',
          created_at: createdAt,
          updated_at: updatedAt,
          game_result_id: gameId,
          total_games: 0,
          friendly_games: 0,
          usa_victories: 0,
          usa_losses: 0,
          usa_ties: 0,
          ussr_victories: 0,
          ussr_losses: 0,
          ussr_ties: 0,
        },
        {
          player_id: BigInt(ussrPlayerId),
          rating: newUssrRating,
          game_code: 'recr',
          created_at: createdAt,
          updated_at: updatedAt,
          game_result_id: gameId,
          total_games: 0,
          friendly_games: 0,
          usa_victories: 0,
          usa_losses: 0,
          usa_ties: 0,
          ussr_victories: 0,
          ussr_losses: 0,
          ussr_ties: 0,
        },
      ],
    });

    return { usaRating, ussrRating };
  }

  public async getWinTypeChartData(userId: string, fromDate?: Date): Promise<any> {
    try {
      const usaStats = await this.databaseService.$queryRaw<any[]>`
      SELECT 
        COUNT(*) as total_games,
        SUM(CASE WHEN game_winner = '1' THEN 1 ELSE 0 END) as wins,
        SUM(CASE WHEN game_winner = '2' THEN 1 ELSE 0 END) as losses,
        SUM(CASE WHEN game_winner = '3' THEN 1 ELSE 0 END) as ties,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'DEFCON' THEN 1 ELSE 0 END) as defcon_wins,
        SUM(CASE WHEN game_winner = '1' AND (end_mode = 'Final Scoring' OR end_mode = 'Europe Control') THEN 1 ELSE 0 END) as final_scoring_wins,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'VP Track (+20)' THEN 1 ELSE 0 END) as vp_track_wins,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Wargames' THEN 1 ELSE 0 END) as wargames_wins,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Forfeit' THEN 1 ELSE 0 END) as forfeit_wins,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Timer Expired' THEN 1 ELSE 0 END) as timer_wins,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Cuban Missile Crisis' THEN 1 ELSE 0 END) as cuban_wins,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Scoring Card Held' THEN 1 ELSE 0 END) as scoring_card_wins,
        SUM(CASE WHEN game_winner = '1' AND (end_mode IS NULL OR end_mode NOT IN ('DEFCON', 'Final Scoring', 'Europe Control', 'VP Track (+20)', 'Wargames', 'Forfeit', 'Timer Expired', 'Cuban Missile Crisis', 'Scoring Card Held')) THEN 1 ELSE 0 END) as unknown_wins,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'DEFCON' THEN 1 ELSE 0 END) as defcon_losses,
        SUM(CASE WHEN game_winner = '2' AND (end_mode = 'Final Scoring' OR end_mode = 'Europe Control') THEN 1 ELSE 0 END) as final_scoring_losses,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'VP Track (+20)' THEN 1 ELSE 0 END) as vp_track_losses,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Wargames' THEN 1 ELSE 0 END) as wargames_losses,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Forfeit' THEN 1 ELSE 0 END) as forfeit_losses,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Timer Expired' THEN 1 ELSE 0 END) as timer_losses,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Cuban Missile Crisis' THEN 1 ELSE 0 END) as cuban_losses,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Scoring Card Held' THEN 1 ELSE 0 END) as scoring_card_losses,
        SUM(CASE WHEN game_winner = '2' AND (end_mode IS NULL OR end_mode NOT IN ('DEFCON', 'Final Scoring', 'Europe Control', 'VP Track (+20)', 'Wargames', 'Forfeit', 'Timer Expired', 'Cuban Missile Crisis', 'Scoring Card Held')) THEN 1 ELSE 0 END) as unknown_losses
      FROM game_results
      WHERE usa_player_id = ${userId} 
      AND (${fromDate ?? null} IS NULL OR game_date >= ${fromDate})
    `;

    // SQL query to get win/loss statistics for USSR
    const ussrStats = await this.databaseService.$queryRaw<any[]>`
      SELECT 
        COUNT(*) as total_games,
        SUM(CASE WHEN game_winner = '2' THEN 1 ELSE 0 END) as wins,
        SUM(CASE WHEN game_winner = '1' THEN 1 ELSE 0 END) as losses,
        SUM(CASE WHEN game_winner = '3' THEN 1 ELSE 0 END) as ties,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'DEFCON' THEN 1 ELSE 0 END) as defcon_wins,
        SUM(CASE WHEN game_winner = '2' AND (end_mode = 'Final Scoring' OR end_mode = 'Europe Control') THEN 1 ELSE 0 END) as final_scoring_wins,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'VP Track (+20)' THEN 1 ELSE 0 END) as vp_track_wins,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Wargames' THEN 1 ELSE 0 END) as wargames_wins,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Forfeit' THEN 1 ELSE 0 END) as forfeit_wins,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Timer Expired' THEN 1 ELSE 0 END) as timer_wins,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Cuban Missile Crisis' THEN 1 ELSE 0 END) as cuban_wins,
        SUM(CASE WHEN game_winner = '2' AND end_mode = 'Scoring Card Held' THEN 1 ELSE 0 END) as scoring_card_wins,
        SUM(CASE WHEN game_winner = '2' AND (end_mode IS NULL OR end_mode NOT IN ('DEFCON', 'Final Scoring', 'Europe Control', 'VP Track (+20)', 'Wargames', 'Forfeit', 'Timer Expired', 'Cuban Missile Crisis', 'Scoring Card Held')) THEN 1 ELSE 0 END) as unknown_wins,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'DEFCON' THEN 1 ELSE 0 END) as defcon_losses,
        SUM(CASE WHEN game_winner = '1' AND (end_mode = 'Final Scoring' OR end_mode = 'Europe Control') THEN 1 ELSE 0 END) as final_scoring_losses,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'VP Track (+20)' THEN 1 ELSE 0 END) as vp_track_losses,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Wargames' THEN 1 ELSE 0 END) as wargames_losses,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Forfeit' THEN 1 ELSE 0 END) as forfeit_losses,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Timer Expired' THEN 1 ELSE 0 END) as timer_losses,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Cuban Missile Crisis' THEN 1 ELSE 0 END) as cuban_losses,
        SUM(CASE WHEN game_winner = '1' AND end_mode = 'Scoring Card Held' THEN 1 ELSE 0 END) as scoring_card_losses,
        SUM(CASE WHEN game_winner = '1' AND (end_mode IS NULL OR end_mode NOT IN ('DEFCON', 'Final Scoring', 'Europe Control', 'VP Track (+20)', 'Wargames', 'Forfeit', 'Timer Expired', 'Cuban Missile Crisis', 'Scoring Card Held')) THEN 1 ELSE 0 END) as unknown_losses
      FROM game_results
      WHERE ussr_player_id = ${userId} 
      AND (${fromDate ?? null} IS NULL OR game_date >= ${fromDate})
    `;
      const result = {
        usaStats,
        ussrStats,
      };
      return result;
    } catch (error) {
      console.error('Error executing SQL query:', error);
      throw new Error('Failed to fetch chart data');
    }
  }
  
}

