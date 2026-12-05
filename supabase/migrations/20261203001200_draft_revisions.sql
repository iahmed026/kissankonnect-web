begin;
alter table kissan.crop_listings add column inspection_revision integer not null default 1 check(inspection_revision>=1);
alter table kissan.ai_inspections add column revision integer not null default 1 check(revision>=1);
drop index kissan.ai_inspection_stage_pass_idx;
drop index kissan.ai_inspection_photo_pass_idx;
create unique index ai_inspection_stage_pass_idx on kissan.ai_inspections(listing_id,revision,stage) where passed;
create unique index ai_inspection_photo_pass_idx on kissan.ai_inspections(listing_id,revision,sha256) where passed;
commit;

