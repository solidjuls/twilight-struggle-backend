-- email_log table: tracks every email send attempt (success and failure)
-- Used for: daily Gmail limit enforcement, reminder dedup, audit trail

CREATE TABLE email_log (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sent_at        DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  recipient      VARCHAR(255) NOT NULL,
  email_type     VARCHAR(50) NOT NULL COMMENT 'game-submitted, reminder-30d, reminder-15d, reminder-5d, reminder-1d, password-reset, etc.',
  success        BOOLEAN NOT NULL,
  game_code      VARCHAR(100) NULL COMMENT 'for reminder dedup',
  usa_player_id  BIGINT UNSIGNED NULL COMMENT 'for reminder dedup',
  ussr_player_id BIGINT UNSIGNED NULL COMMENT 'for reminder dedup',
  PRIMARY KEY (id),
  INDEX email_log_reminder_dedup_index (game_code, usa_player_id, ussr_player_id, email_type),
  INDEX email_log_sent_at_index (sent_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
