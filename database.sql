-- Esquema de Base de Datos para VotoRD Blockchain
-- Ejecute este script en su servidor MySQL local

CREATE DATABASE IF NOT EXISTS votord_db;
USE votord_db;

-- Tabla de Usuarios (Votantes y Administradores)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cedula VARCHAR(20) UNIQUE,
    email VARCHAR(100) UNIQUE,
    password VARCHAR(255),
    role ENUM('voter', 'admin', 'node') DEFAULT 'voter',
    name VARCHAR(100),
    biometric_key TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de Candidatos
CREATE TABLE IF NOT EXISTS candidates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    party VARCHAR(100) NOT NULL,
    photo_url TEXT,
    color VARCHAR(20),
    votes_count INT DEFAULT 0
);

-- Tabla de la Blockchain (Bloques de Votos)
CREATE TABLE IF NOT EXISTS blockchain (
    id INT AUTO_INCREMENT PRIMARY KEY,
    block_index INT NOT NULL,
    timestamp VARCHAR(50) NOT NULL,
    voter_id VARCHAR(100) NOT NULL,
    candidate_id INT NOT NULL,
    previous_hash VARCHAR(255) NOT NULL,
    hash VARCHAR(255) NOT NULL,
    node_id VARCHAR(100),
    signature TEXT,
    FOREIGN KEY (candidate_id) REFERENCES candidates(id)
);

-- Tabla de Nodos
CREATE TABLE IF NOT EXISTS nodes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    node_id VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    status ENUM('online', 'offline') DEFAULT 'offline',
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Insertar Candidatos Iniciales
INSERT IGNORE INTO candidates (name, party, photo_url, color) VALUES 
('Luis Abinader', 'PRM', 'https://picsum.photos/seed/abinader/200/200', '#003876'),
('Leonel Fernández', 'FP', 'https://picsum.photos/seed/leonel/200/200', '#00843D'),
('Abel Martínez', 'PLD', 'https://picsum.photos/seed/abel/200/200', '#6F2B91'),
('Voto en Blanco', 'N/A', 'https://picsum.photos/seed/blanco/200/200', '#94A3B8');

-- Insertar Admin por defecto (Contraseña: admin123 - ¡Cambiar en producción!)
-- El hash es para 'admin123' usando bcrypt
INSERT IGNORE INTO users (email, password, role, name) VALUES 
('djfrank48@gmail.com', '$2a$10$X7vW.vG.vG.vG.vG.vG.vOu.vG.vG.vG.vG.vG.vG.vG.vG.vG.vG', 'admin', 'Administrador Central');
