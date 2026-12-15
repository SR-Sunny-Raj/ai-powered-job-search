WITH catalog (slug, name, category, url, status, provider, provider_key) AS (
  VALUES
    ('cognizant', 'Cognizant', 'SERVICE_BASED', 'https://careers.cognizant.com/india-en/jobs/', 'SUPPORTED', 'CUSTOM', 'cognizant-india'),
    ('wipro', 'Wipro', 'SERVICE_BASED', 'https://careers.wipro.com/', 'PARTIAL', 'STRUCTURED_WEB', 'https://careers.wipro.com/')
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
INSERT INTO "CareerPortal" (
  "id",
  "canonicalUrl",
  "companyId",
  "status",
  "provider",
  "providerKey"
)
SELECT
  gen_random_uuid()::text,
  catalog.url,
  companies."id",
  catalog.status::"PortalStatus",
  catalog.provider::"PortalProvider",
  catalog.provider_key
FROM catalog
JOIN companies ON companies."slug" = catalog.slug
ON CONFLICT ("canonicalUrl") DO UPDATE
  SET "companyId" = EXCLUDED."companyId",
      "status" = EXCLUDED."status",
      "provider" = EXCLUDED."provider",
      "providerKey" = EXCLUDED."providerKey";
