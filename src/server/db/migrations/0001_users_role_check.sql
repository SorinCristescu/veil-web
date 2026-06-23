ALTER TABLE "users" ADD CONSTRAINT "users_role_check" CHECK ("users"."role" IN ('player','creator','admin','merchant'));
