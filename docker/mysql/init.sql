CREATE DATABASE IF NOT EXISTS shopease_users;
CREATE DATABASE IF NOT EXISTS shopease_products;
CREATE DATABASE IF NOT EXISTS shopease_orders;
CREATE DATABASE IF NOT EXISTS shopease_payments;

CREATE USER IF NOT EXISTS 'shopease'@'%' IDENTIFIED BY 'shopease';
GRANT ALL PRIVILEGES ON shopease_users.* TO 'shopease'@'%';
GRANT ALL PRIVILEGES ON shopease_products.* TO 'shopease'@'%';
GRANT ALL PRIVILEGES ON shopease_orders.* TO 'shopease'@'%';
GRANT ALL PRIVILEGES ON shopease_payments.* TO 'shopease'@'%';
FLUSH PRIVILEGES;
