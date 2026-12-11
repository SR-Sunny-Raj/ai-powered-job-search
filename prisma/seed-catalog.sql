WITH catalog (slug, name, category, url) AS (
  VALUES
    ('tcs', 'TCS', 'SERVICE_BASED', 'https://www.tcs.com/careers'),
    ('freshworks', 'Freshworks', 'MID_TIER_PRODUCT', 'https://careers.smartrecruiters.com/Freshworks'),
    ('microsoft', 'Microsoft', 'TOP_PRODUCT', 'https://careers.microsoft.com/')
),
companies AS (
  INSERT INTO "Company" ("id", "slug", "name", "category")
  SELECT gen_random_uuid()::text, slug, name, category::"CompanyCategory"
  FROM catalog
  ON CONFLICT ("slug") DO UPDATE
    SET "name" = EXCLUDED."name",
        "category" = EXCLUDED."category"
  RETURNING "id", "slug"
)
INSERT INTO "CareerPortal" ("id", "canonicalUrl", "companyId")
SELECT gen_random_uuid()::text, catalog.url, companies."id"
FROM catalog
JOIN companies ON companies."slug" = catalog.slug
ON CONFLICT ("canonicalUrl") DO UPDATE
  SET "companyId" = EXCLUDED."companyId";