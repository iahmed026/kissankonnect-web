begin;
alter table kissan.users add column profile_photo_path text unique;
alter table kissan.inspector_profiles add column qualification_photo_path text unique;
commit;

