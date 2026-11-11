-- Esquema inicial para una base vacía en MySQL 8.
-- Todas las tablas operativas deben utilizar InnoDB y utf8mb4.
CREATE TABLE users (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(160) NOT NULL,
 email VARCHAR(190) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 role ENUM('coordinador','capturista') NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE employees (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 employee_key VARCHAR(40) NOT NULL UNIQUE,
 name VARCHAR(200) NOT NULL,
 department VARCHAR(160) NOT NULL,
 staff_group VARCHAR(50) NOT NULL,
 job_title VARCHAR(200) NOT NULL,
 curp CHAR(18) NOT NULL UNIQUE,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX employee_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE courses (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(255) NOT NULL UNIQUE,
 requires_evaluation BOOLEAN NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Los alias se aprueban manualmente; #2 no se elimina automáticamente.
CREATE TABLE course_aliases (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 source_name VARCHAR(255) NOT NULL UNIQUE,
 course_id BIGINT UNSIGNED NOT NULL,
 approved_by BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY(course_id) REFERENCES courses(id),
 FOREIGN KEY(approved_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE course_editions (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 course_id BIGINT UNSIGNED NOT NULL,
 start_date DATE NOT NULL,
 end_date DATE NOT NULL,
 instructor VARCHAR(200) NULL,
 duration_hours DECIMAL(7,2) NULL,
 requires_evaluation BOOLEAN NOT NULL,
 passing_grade DECIMAL(3,1) NOT NULL DEFAULT 6.0,
 FOREIGN KEY(course_id) REFERENCES courses(id),
 CHECK(end_date >= start_date),
 CHECK(passing_grade = 6.0),
 CHECK(duration_hours IS NULL OR duration_hours > 0),
 INDEX edition_lookup(course_id,start_date,end_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE participations (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 employee_id BIGINT UNSIGNED NOT NULL,
 edition_id BIGINT UNSIGNED NOT NULL,
 attendance ENUM('sin_capturar','asistio','no_asistio') NOT NULL DEFAULT 'sin_capturar',
 grade DECIMAL(3,1) NULL,
 notes TEXT NULL,
 department_at_training VARCHAR(160) NULL,
 group_at_training VARCHAR(50) NULL,
 job_at_training VARCHAR(200) NULL,
 updated_by BIGINT UNSIGNED NULL,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE KEY participant_once(employee_id,edition_id),
 FOREIGN KEY(employee_id) REFERENCES employees(id),
 FOREIGN KEY(edition_id) REFERENCES course_editions(id),
 FOREIGN KEY(updated_by) REFERENCES users(id),
 CHECK(grade IS NULL OR grade BETWEEN 0 AND 10)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE certificates (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 participation_id BIGINT UNSIGNED NOT NULL,
 private_path VARCHAR(255) NOT NULL UNIQUE,
 original_filename VARCHAR(255) NOT NULL,
 sha256 CHAR(64) NOT NULL,
 byte_size BIGINT UNSIGNED NOT NULL,
 uploaded_by BIGINT UNSIGNED NOT NULL,
 uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 superseded_at TIMESTAMP NULL,
 FOREIGN KEY(participation_id) REFERENCES participations(id),
 FOREIGN KEY(uploaded_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE import_batches (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 filename VARCHAR(255) NOT NULL,
 sha256 CHAR(64) NOT NULL,
 status ENUM('pendiente','revision','confirmado','rechazado') NOT NULL DEFAULT 'pendiente',
 identity_continuity_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
 uploaded_by BIGINT UNSIGNED NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 confirmed_at TIMESTAMP NULL,
 FOREIGN KEY(uploaded_by) REFERENCES users(id),
 INDEX batch_file(sha256)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE import_rows (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 batch_id BIGINT UNSIGNED NOT NULL,
 -- Ordinal dentro del lote web. La fila 0 conserva los metadatos y raw_data incluye la fila original.
 excel_row INT UNSIGNED NOT NULL,
 raw_data JSON NOT NULL,
 review_status ENUM('pendiente','nuevo','existente','conflicto','ignorado') NOT NULL DEFAULT 'pendiente',
 participation_id BIGINT UNSIGNED NULL,
 UNIQUE KEY original_row(batch_id,excel_row),
 FOREIGN KEY(batch_id) REFERENCES import_batches(id),
 FOREIGN KEY(participation_id) REFERENCES participations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE audit_events (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 action VARCHAR(80) NOT NULL,
 entity_type VARCHAR(80) NOT NULL,
 entity_id BIGINT UNSIGNED NOT NULL,
 previous_data JSON NULL,
 new_data JSON NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- El backend valida que una edición sin evaluación tenga calificación NULL.
