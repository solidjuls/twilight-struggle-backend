import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class HomepageService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getHomepageData() {
    // Status 2 = Registration Open, Status 4 = Ongoing
    const registrationOpenStatus = 2;
    const ongoingStatus = 4;

    // Get tournaments with status 2 or 4, including registration counts
    const tournaments = await this.databaseService.tournaments.findMany({
      where: {
        parent_id: null,
        status_id: { in: [registrationOpenStatus, ongoingStatus] },
      },
      select: {
        id: true,
        tournament_name: true,
        status_id: true,
        _count: {
          select: {
            tournament_registration: true,
          },
        },
      },
      orderBy: {
        created_at: 'desc',
      },
    });

    // Get total players and distinct countries for ongoing tournaments only (status 4)
    const ongoingTournamentIds = tournaments
      .filter(t => t.status_id === ongoingStatus)
      .map(t => t.id);

    let totalPlayers = 0;
    let distinctCountries = 0;

    if (ongoingTournamentIds.length > 0) {
      // Count distinct players registered in ongoing tournaments
      const registrations = await this.databaseService.tournament_registration.findMany({
        where: {
          tournamentId: { in: ongoingTournamentIds },
          userId: { not: null },
        },
        select: {
          userId: true,
          users: {
            select: {
              country_id: true,
            },
          },
        },
      });

      const uniquePlayerIds = new Set(
        registrations
          .map(r => r.userId?.toString())
          .filter(id => id !== undefined)
      );
      totalPlayers = uniquePlayerIds.size;

      // Count distinct countries of players in ongoing tournaments
      const uniqueCountries = new Set(
        registrations
          .map(r => r.users?.country_id)
          .filter(id => id !== null && id !== undefined)
          .map(id => id.toString())
      );
      distinctCountries = uniqueCountries.size;
    }

    // Get total game results count
    const totalGames = await this.databaseService.game_results.count();

    // Get latest 5 games with video links
    const topVideoGames = await this.databaseService.game_results.findMany({
      where: {
        video1: { not: null },
      },
      select: {
        id: true,
        usa_player_id: true,
        ussr_player_id: true,
        video1: true,
        game_date: true,
        tournaments: {
          select: { tournament_name: true },
        },
        users_game_results_usa_player_idTousers: {
          select: {
            first_name: true,
            last_name: true,
            countries: { select: { tld_code: true } },
          },
        },
        users_game_results_ussr_player_idTousers: {
          select: {
            first_name: true,
            last_name: true,
            countries: { select: { tld_code: true } },
          },
        },
      },
      orderBy: { reported_at: 'desc' },
      take: 5,
    });

    const topVideos = topVideoGames.map(game => {
      const usa = game.users_game_results_usa_player_idTousers;
      const ussr = game.users_game_results_ussr_player_idTousers;
      return {
        usaPlayerId: game.usa_player_id.toString(),
        ussrPlayerId: game.ussr_player_id.toString(),
        usaPlayer: `${usa?.first_name || ''} ${usa?.last_name || ''}`.trim(),
        ussrPlayer: `${ussr?.first_name || ''} ${ussr?.last_name || ''}`.trim(),
        usaCountryCode: usa?.countries?.tld_code || '',
        ussrCountryCode: ussr?.countries?.tld_code || '',
        tournamentName: game.tournaments?.tournament_name || 'Unknown',
        gameDate: game.game_date,
        videoURL: game.video1 || '',
      };
    });

    return {
      tournaments: tournaments.map(t => ({
        id: t.id,
        name: t.tournament_name,
        statusId: t.status_id,
        registrations: t._count.tournament_registration,
      })),
      totalPlayers,
      distinctCountries,
      totalGames,
      topVideos,
    };
  }
}
