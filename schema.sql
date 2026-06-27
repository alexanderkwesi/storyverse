-- ============================================================
--  STORYVERSE — DATABASE SCHEMA
--  MySQL 8.0+ / MariaDB 10.5+
--  Run once to set up all tables
-- ============================================================

CREATE DATABASE IF NOT EXISTS storyverse CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE storyverse;

-- ---- USERS ----
CREATE TABLE IF NOT EXISTS users (
    id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    first_name            VARCHAR(80)  NOT NULL,
    last_name             VARCHAR(80)  NOT NULL,
    pen_name              VARCHAR(120) NULL,
    display_name          VARCHAR(120) NULL,
    email                 VARCHAR(255) NOT NULL UNIQUE,
    password_hash         VARCHAR(255) NOT NULL,
    role                  ENUM('reader','creator','admin') NOT NULL DEFAULT 'reader',
    plan                  VARCHAR(30)  NOT NULL DEFAULT 'free',
    status                ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',
    bio                   TEXT NULL,
    genre_spec            VARCHAR(200) NULL,
    social_url            VARCHAR(300) NULL,
    voice_pref            VARCHAR(40)  DEFAULT 'dramatic',
    avatar_url            VARCHAR(500) NULL,
    stripe_customer_id    VARCHAR(80)  NULL,
    stripe_subscription_id VARCHAR(80) NULL,
    next_billing_date     DATE NULL,
    payg_balance_pence    INT UNSIGNED DEFAULT 0,
    bank_details_raw      TEXT NULL COMMENT 'encrypted in production',
    last_login            DATETIME NULL,
    created_at            DATETIME NOT NULL,
    INDEX idx_email (email),
    INDEX idx_role (role),
    INDEX idx_status (status)
) ENGINE=InnoDB;

-- ---- JWT REFRESH TOKENS ----
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id     INT UNSIGNED NOT NULL,
    token_hash  CHAR(64)     NOT NULL UNIQUE,
    expires_at  DATETIME     NOT NULL,
    revoked     TINYINT(1)   NOT NULL DEFAULT 0,
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user (user_id),
    INDEX idx_hash (token_hash),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- RATE LIMITS ----
CREATE TABLE IF NOT EXISTS rate_limits (
    `key`        VARCHAR(120) PRIMARY KEY,
    attempts     SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    window_start INT UNSIGNED NOT NULL
) ENGINE=InnoDB;

-- ---- STORIES ----
CREATE TABLE IF NOT EXISTS stories (
    id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id     INT UNSIGNED NOT NULL COMMENT 'creator',
    title       VARCHAR(300) NOT NULL,
    genre       VARCHAR(80)  NOT NULL,
    description TEXT         NULL,
    cover_url   VARCHAR(500) NULL,
    status      ENUM('active','draft','removed') NOT NULL DEFAULT 'active',
    created_at  DATETIME NOT NULL,
    updated_at  DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user (user_id),
    INDEX idx_genre (genre),
    INDEX idx_status (status),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- EPISODES ----
CREATE TABLE IF NOT EXISTS episodes (
    id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    story_id              INT UNSIGNED NOT NULL,
    creator_id            INT UNSIGNED NOT NULL,
    episode_number        SMALLINT UNSIGNED NOT NULL,
    episode_title         VARCHAR(300) NOT NULL,
    content               LONGTEXT NOT NULL,
    price                 DECIMAL(8,2) NOT NULL DEFAULT 1.99,
    status                ENUM('published','draft','removed') NOT NULL DEFAULT 'draft',
    subscription_included TINYINT(1) NOT NULL DEFAULT 1,
    cover_url             VARCHAR(500) NULL,
    word_count            INT UNSIGNED NULL,
    created_at            DATETIME NOT NULL,
    UNIQUE KEY uq_story_ep (story_id, episode_number),
    INDEX idx_story (story_id),
    INDEX idx_creator (creator_id),
    INDEX idx_status (status),
    FOREIGN KEY (story_id)   REFERENCES stories(id) ON DELETE CASCADE,
    FOREIGN KEY (creator_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ---- UNLOCKED EPISODES (reader access) ----
CREATE TABLE IF NOT EXISTS unlocked_episodes (
    user_id      INT UNSIGNED NOT NULL,
    episode_id   INT UNSIGNED NOT NULL,
    unlocked_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    unlock_method ENUM('purchase','subscription','free') NOT NULL DEFAULT 'purchase',
    PRIMARY KEY (user_id, episode_id),
    INDEX idx_user (user_id),
    INDEX idx_episode (episode_id),
    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
    FOREIGN KEY (episode_id) REFERENCES episodes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- ORDERS ----
CREATE TABLE IF NOT EXISTS orders (
    id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    episode_id            INT UNSIGNED NOT NULL,
    buyer_id              INT UNSIGNED NOT NULL,
    creator_id            INT UNSIGNED NOT NULL,
    gross_pence           INT UNSIGNED NOT NULL,
    platform_fee_pence    INT UNSIGNED NOT NULL,
    creator_earning_pence INT UNSIGNED NOT NULL,
    stripe_pi_id          VARCHAR(80)  NULL,
    status                ENUM('pending','completed','refunded') NOT NULL DEFAULT 'pending',
    created_at            DATETIME NOT NULL,
    INDEX idx_buyer   (buyer_id),
    INDEX idx_creator (creator_id),
    INDEX idx_episode (episode_id),
    INDEX idx_date    (created_at),
    FOREIGN KEY (episode_id) REFERENCES episodes(id),
    FOREIGN KEY (buyer_id)   REFERENCES users(id),
    FOREIGN KEY (creator_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ---- CREATOR WALLETS ----
CREATE TABLE IF NOT EXISTS creator_wallets (
    user_id    INT UNSIGNED PRIMARY KEY,
    balance    INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'pence',
    updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- CREATOR PAYOUTS ----
CREATE TABLE IF NOT EXISTS creator_payouts (
    id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id      INT UNSIGNED NOT NULL,
    amount_pence INT UNSIGNED NOT NULL,
    status       ENUM('pending','paid','failed') NOT NULL DEFAULT 'pending',
    method       VARCHAR(40) NOT NULL DEFAULT 'bank_transfer',
    stripe_transfer_id VARCHAR(80) NULL,
    created_at   DATETIME NOT NULL,
    INDEX idx_user (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ---- CREATOR BANK ACCOUNTS ----
CREATE TABLE IF NOT EXISTS creator_bank_accounts (
    id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id            INT UNSIGNED NOT NULL UNIQUE,
    holder_name        VARCHAR(160) NOT NULL,
    sort_code          CHAR(8)      NOT NULL,
    account_number     VARCHAR(20)  NOT NULL COMMENT 'encrypt in production',
    bank_name          VARCHAR(100) NOT NULL,
    stripe_account_id  VARCHAR(80)  NULL,
    verified           TINYINT(1)   NOT NULL DEFAULT 0,
    created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- REVIEWS ----
CREATE TABLE IF NOT EXISTS reviews (
    id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id     INT UNSIGNED NOT NULL,
    episode_id  INT UNSIGNED NOT NULL,
    rating      TINYINT UNSIGNED NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body        TEXT NULL,
    created_at  DATETIME NOT NULL,
    UNIQUE KEY uq_user_ep (user_id, episode_id),
    INDEX idx_episode (episode_id),
    INDEX idx_user    (user_id),
    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
    FOREIGN KEY (episode_id) REFERENCES episodes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- READING PROGRESS ----
CREATE TABLE IF NOT EXISTS reading_progress (
    user_id      INT UNSIGNED NOT NULL,
    episode_id   INT UNSIGNED NOT NULL,
    progress_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    updated_at   DATETIME NOT NULL,
    PRIMARY KEY (user_id, episode_id),
    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
    FOREIGN KEY (episode_id) REFERENCES episodes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- FOLLOWS (reader follows creator) ----
CREATE TABLE IF NOT EXISTS follows (
    reader_id    INT UNSIGNED NOT NULL,
    creator_id   INT UNSIGNED NOT NULL,
    followed_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (reader_id, creator_id),
    INDEX idx_creator (creator_id),
    FOREIGN KEY (reader_id)  REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- PLATFORM EARNINGS LOG ----
CREATE TABLE IF NOT EXISTS platform_earnings (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id        INT UNSIGNED NOT NULL,
    amount_pence    INT UNSIGNED NOT NULL,
    created_at      DATETIME NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB;
