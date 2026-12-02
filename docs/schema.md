# Schema

All tables live in **Supabase PostgreSQL** and are defined in [schema.prisma](file:///c:/Busy_Assignment/backend/prisma/schema.prisma).

## 1. Tables, Columns & Types

- **`users`**: `id` (UUID PK), `email` (Text, unique), `password_hash` (Text), `name` (Text), `role` (Enum `FLEET_MANAGER | TECHNICIAN`), `created_at` (Timestamp), `updated_at` (Timestamp).
- **`vehicles`**: `id` (UUID PK), `registration_number` (Text, unique), `make` (Text), `model` (Text), `current_odometer` (Int), `date_interval_days` (Int), `mileage_interval_km` (Int), `grace_period_days` (Int, default 7), `last_service_date` (Timestamp), `last_service_odometer` (Int), `is_archived` (Boolean, default false), `archived_at` (Timestamp?), `created_at`, `updated_at`.
- **`service_records`**: `id` (UUID PK), `vehicle_id` (UUID FK -> `vehicles`), `description` (Text), `status` (Enum `DUE | BOOKED | IN_SERVICE | COMPLETED`), `due_date` (Timestamp), `scheduled_date` (Timestamp?), `started_at` (Timestamp?), `completed_at` (Timestamp?), `completed_odometer` (Int?), `created_by_id` (UUID FK -> `users`), `created_at`, `updated_at`.
- **`service_assignments`**: `id` (UUID PK), `service_record_id` (UUID FK -> `service_records`), `technician_id` (UUID FK -> `users`), `assigned_by_id` (UUID FK -> `users`), `assigned_at` (Timestamp). Unique constraint on `(service_record_id, technician_id)`.
- **`service_timeline_events`**: `id` (UUID PK), `service_record_id` (UUID FK -> `service_records`), `actor_id` (UUID FK -> `users`), `event_type` (Enum `CREATED | STATUS_CHANGED | TECHNICIAN_ASSIGNED | TECHNICIAN_UNASSIGNED | DESCRIPTION_UPDATED | NOTE_ADDED`), `old_value` (Text?), `new_value` (Text?), `note` (Text?), `created_at` (Timestamp).
- **`odometer_logs`**: `id` (UUID PK), `vehicle_id` (UUID FK -> `vehicles`), `reading` (Int), `source` (Enum `MANUAL | CSV_BULK | SERVICE_COMPLETION`), `recorded_by_id` (UUID FK -> `users`), `created_at` (Timestamp).
- **`alert_dismissals`**: `id` (UUID PK), `vehicle_id` (UUID FK -> `vehicles`), `service_record_id` (UUID unique FK -> `service_records`), `dismissed_by_id` (UUID FK -> `users`), `dismissed_at` (Timestamp).

## 2. Relationships (One-to-Many vs Many-to-Many)

- **One-to-Many:**
  - `vehicles` → `service_records` (1 vehicle has many service records)
  - `vehicles` → `odometer_logs` (1 vehicle has many odometer readings)
  - `service_records` → `service_timeline_events` (1 record has many immutable events)
  - `users` → `service_records` (`created_by_id`)
- **Many-to-Many:**
  - `service_records` ↔ `users` (technicians) via `service_assignments` (a record can have multiple technicians, and a technician can be assigned to many records).
- **One-to-One:**
  - `service_records` ↔ `alert_dismissals` (`service_record_id` is unique so dismissing an alert applies only to that specific overdue cycle).

## 3. Database Constraints vs Application Rules

- **Enforced by Database:** Primary/foreign keys (`onDelete: Restrict` on vehicles/users to protect history), unique `users.email`, unique `vehicles.registration_number`, unique `(service_record_id, technician_id)`, unique `alert_dismissals.service_record_id`, and enum types (`Role`, `ServiceStatus`, `TimelineEventType`).
- **Enforced by Application Code:** Monotonic odometer checks (`newOdometer >= currentOdometer`), strict state machine transitions (`DUE -> BOOKED -> IN_SERVICE -> COMPLETED`), booking prerequisites (requires `scheduledDate` + >=1 technician), RBAC scoping, and append-only timeline enforcement (no `PATCH`/`DELETE` routes exist for `service_timeline_events`). Keeping complex multi-table state rules in Express + Prisma transactions allows returning descriptive HTTP 400/403 messages to the user.

## 4. Deliberate Denormalisation

- `vehicles.last_service_date` and `vehicles.last_service_odometer` are stored directly on `vehicles` (and updated atomically on `COMPLETED`) instead of computing `MAX(completed_at)` across `service_records` on every fleet list query.
- `vehicles.current_odometer` is stored on `vehicles` alongside `odometer_logs` so due checks and bulk CSV validation are O(1) lookups.

## 5. What Would Break First at 100x Data?

1. **Vehicle list due-evaluation loop (`GET /api/vehicles`):** Currently iterates over active vehicles in a transaction to check date intervals. At 100x scale, this should move to a scheduled background cron job rather than running on page load.
2. **`ILIKE` substring search on `service_records.description`:** At 100x rows, `%search%` will do sequential scans unless backed by a PostgreSQL GIN trigram index (`pg_trgm`) or full-text `tsvector`.
3. **CSV bulk upload loop:** Processing rows sequentially one-by-one inside HTTP requests would hit request timeouts at 10,000+ rows and should be offloaded to a batch/queue worker.
