-- Events tablosu (Gelen olayların ham kaydı)
CREATE TABLE events (
                        id BIGSERIAL PRIMARY KEY,
                        event_id VARCHAR(100) NOT NULL UNIQUE,
                        event_type VARCHAR(100) NOT NULL,
                        payload JSONB NOT NULL,
                        status VARCHAR(50) NOT NULL,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Outbox tablosu (Kafka'ya fırlatılacak olayların güvenli kaydı)
CREATE TABLE outbox_events (
                               id BIGSERIAL PRIMARY KEY,
                               event_id VARCHAR(100) NOT NULL,
                               aggregate_type VARCHAR(100) NOT NULL,
                               aggregate_id VARCHAR(100) NOT NULL,
                               event_type VARCHAR(100) NOT NULL,
                               payload JSONB NOT NULL,
                               processed BOOLEAN DEFAULT FALSE,
                               created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Index'ler (Performanslı sorgulama için)
CREATE INDEX idx_events_event_id ON events(event_id);
CREATE INDEX idx_outbox_unprocessed ON outbox_events(processed) WHERE processed = FALSE;