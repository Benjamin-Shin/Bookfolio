-- 모임서가 대표 이미지 URL.
alter table bookfolio.libraries
add column if not exists image_url text;

comment on column bookfolio.libraries.image_url is '모임서가 대표 이미지 URL';
