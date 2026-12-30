export const schema = `
CREATE TABLE IF NOT EXISTS riders(id text primary key,created timestamptz default now());
CREATE TABLE IF NOT EXISTS drivers(id text primary key, name text not null,vehicle text unique not null,car text not null,city text not null,lat float8 not null,lng float8 not null,modes text[] not null,review boolean default false,seen bigint, secret text);
CREATE TABLE IF NOT EXISTS quotes(id uuid primary key,rider text references riders,data jsonb not null);
CREATE TABLE IF NOT EXISTS trips(id uuid primary key,rider text references riders,quote uuid unique references quotes,driver text references drivers,mode text not null check(mode in ('AC','NON_AC')),state text not null check(state in ('SEARCHING','ACCEPTED','MOVING_TO_PICKUP','ARRIVED','IN_TRIP','CANCELLED_FREE','CANCELLED_PAID','COMPLETED')),otp text not null,attempts int default 0,blocked float8,progress float8,best float8,start float8,ac boolean,tip int,fee int default 0,created timestamptz default now());
CREATE UNIQUE INDEX IF NOT EXISTS active_rider ON trips(rider) WHERE state NOT IN ('CANCELLED_FREE','CANCELLED_PAID','COMPLETED');
CREATE UNIQUE INDEX IF NOT EXISTS active_driver ON trips(driver) WHERE state NOT IN ('CANCELLED_FREE','CANCELLED_PAID','COMPLETED');
CREATE TABLE IF NOT EXISTS offers(trip uuid references trips,driver text references drivers,expires float8,primary key(trip,driver));
CREATE TABLE IF NOT EXISTS events(id bigserial primary key,trip uuid references trips,driver text,state text,at timestamptz default clock_timestamp());
CREATE TABLE IF NOT EXISTS gps(id bigserial primary key,trip uuid references trips,driver text,lat float8,lng float8,at timestamptz default clock_timestamp());
CREATE INDEX IF NOT EXISTS gps_trip ON gps(trip,id);
CREATE TABLE IF NOT EXISTS incidents(id bigserial primary key,trip uuid references trips,quote uuid references quotes,driver text,vehicle text,mode text,point jsonb,at timestamptz default clock_timestamp());
CREATE OR REPLACE FUNCTION immutable_log() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'Immutable record'; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS protect_log ON incidents;
CREATE TRIGGER protect_log BEFORE UPDATE OR DELETE OR TRUNCATE ON incidents FOR EACH STATEMENT EXECUTE FUNCTION immutable_log();
CREATE TABLE IF NOT EXISTS shares(token text primary key,trip uuid references trips,expires float8);
CREATE TABLE IF NOT EXISTS tickets(id uuid primary key,trip uuid unique references trips,priority text default 'HIGH',payload jsonb,created timestamptz default now(),delivered boolean default false,retry float8 default 0);
`;
