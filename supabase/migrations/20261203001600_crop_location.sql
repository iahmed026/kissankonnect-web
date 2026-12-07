alter table kissan.crop_listings
  add column latitude double precision,
  add column longitude double precision,
  add constraint crop_listing_location_valid check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null
      and latitude between -90 and 90 and longitude between -180 and 180)
  );
