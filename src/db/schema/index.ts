// Drizzle schema entry point. Domain tables are added per stage
// (Stage 1: core data, Stage 3: billing, Stage 5: assessments, ...).
// The neon_auth schema is managed by Neon and is never migrated here;
// user ids are referenced as plain text without cross-schema FKs.
export {};
