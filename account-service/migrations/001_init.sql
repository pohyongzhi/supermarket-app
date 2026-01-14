CREATE TABLE IF NOT EXISTS users (
  user_id CHAR(36) PRIMARY KEY,   -- UUID stored as CHAR(36)
  username VARCHAR(100) NOT NULL,
  address VARCHAR(255)
);