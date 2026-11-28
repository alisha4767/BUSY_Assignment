# Database (Supabase PostgreSQL)

The relational schema is managed via Prisma in `backend/prisma/schema.prisma` and hosted on **Supabase PostgreSQL**.

## Tables
- `users`: Fleet managers and technicians (`FLEET_MANAGER`, `TECHNICIAN`)
- `vehicles`: Fleet vehicles, odometer, date/mileage intervals, grace period, archive state
- `service_records`: Maintenance jobs (`DUE -> BOOKED -> IN_SERVICE -> COMPLETED`)
- `service_assignments`: Many-to-many join between `service_records` and `users` (technicians)
- `service_timeline_events`: Append-only, immutable audit history per service record
- `odometer_logs`: Historical odometer readings from manual edits, CSV bulk uploads, and service completions
- `alert_dismissals`: Tracks dismissed overdue alerts per `service_record_id` so alerts return on future overdue cycles

## Sample Bulk Odometer CSV
Use `database/sample-odometer-upload.csv` to test Goal 7 (partial success & per-row rejection reporting).
