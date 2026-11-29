-- psql -v owner_password=... -v app_password=... -f bootstrap.sql
create role foodflow_owner login password :'owner_password'
  nosuperuser nobypassrls nocreaterole nocreatedb;
create role foodflow_app login password :'app_password'
  nosuperuser nobypassrls nocreaterole nocreatedb;

revoke create on schema public from public;
grant usage, create on schema public to foodflow_owner;
grant usage on schema public to foodflow_app;
