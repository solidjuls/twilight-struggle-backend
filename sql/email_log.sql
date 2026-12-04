-- email_log table: tracks every email send attempt (success and failure)
-- Used for: daily Gmail limit enforcement, reminder dedup, audit trail
-- schedule_id FK with ON DELETE CASCADE: deleting a schedule removes its email_log entries

CREATE TABLE email_log (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sent_at        DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  recipient      VARCHAR(255) NOT NULL,
  email_type     VARCHAR(50) NOT NULL COMMENT 'game-submitted, reminder-30d, reminder-15d, reminder-5d, reminder-1d, password-reset, etc.',
  success        BOOLEAN NOT NULL,
  schedule_id    INT NULL COMMENT 'FK to schedule — CASCADE on delete',
  game_code      VARCHAR(100) NULL,
  usa_player_id  BIGINT UNSIGNED NULL,
  ussr_player_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  INDEX email_log_schedule_type_index (schedule_id, email_type),
  INDEX email_log_sent_at_index (sent_at),
  CONSTRAINT email_log_schedule_fk FOREIGN KEY (schedule_id) REFERENCES schedule(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
