INSERT INTO users (user_id, username, address)
VALUES ('11111111-1111-1111-1111-111111111111', 'demo-user', '123 Demo Street')
ON DUPLICATE KEY UPDATE username=VALUES(username), address=VALUES(address);
