WITH catalog (slug, name, category, url, provider, provider_key) AS (
  VALUES
    ('qualcomm', 'Qualcomm', 'TOP_PRODUCT', 'https://qualcomm.eightfold.ai/careers', 'EIGHTFOLD', 'qualcomm.eightfold.ai|qualcomm.com'),
    ('paypal', 'PayPal', 'TOP_PRODUCT', 'https://paypal.eightfold.ai/careers', 'EIGHTFOLD', 'paypal.eightfold.ai|paypal.com'),

    ('databricks', 'Databricks', 'MID_TIER_PRODUCT', 'https://www.databricks.com/company/careers/open-positions', 'GREENHOUSE', 'databricks'),
    ('okta', 'Okta', 'MID_TIER_PRODUCT', 'https://www.okta.com/company/careers/', 'GREENHOUSE', 'okta'),
    ('mongodb', 'MongoDB', 'MID_TIER_PRODUCT', 'https://www.mongodb.com/careers/job/', 'GREENHOUSE', 'mongodb'),
    ('zscaler', 'Zscaler', 'MID_TIER_PRODUCT', 'https://job-boards.greenhouse.io/zscaler', 'GREENHOUSE', 'zscaler'),
    ('pure-storage', 'Pure Storage', 'MID_TIER_PRODUCT', 'https://job-boards.greenhouse.io/purestorage', 'GREENHOUSE', 'purestorage'),
    ('rubrik', 'Rubrik', 'MID_TIER_PRODUCT', 'https://www.rubrik.com/company/careers', 'GREENHOUSE', 'rubrik'),
    ('pubmatic', 'PubMatic', 'MID_TIER_PRODUCT', 'https://pubmatic.com/job/', 'GREENHOUSE', 'pubmatic'),
    ('glance', 'Glance', 'MID_TIER_PRODUCT', 'https://job-boards.greenhouse.io/glance', 'GREENHOUSE', 'glance'),
    ('zenoti', 'Zenoti', 'MID_TIER_PRODUCT', 'https://job-boards.greenhouse.io/zenoti', 'GREENHOUSE', 'zenoti'),
    ('hevo-data', 'Hevo Data', 'MID_TIER_PRODUCT', 'https://jobs.lever.co/hevodata', 'LEVER', 'hevodata'),
    ('mindtickle', 'MindTickle', 'MID_TIER_PRODUCT', 'https://jobs.lever.co/mindtickle', 'LEVER', 'mindtickle'),
    ('acceldata', 'Acceldata', 'MID_TIER_PRODUCT', 'https://jobs.lever.co/acceldata', 'LEVER', 'acceldata'),
    ('dozee', 'Dozee', 'MID_TIER_PRODUCT', 'https://jobs.lever.co/dozee', 'LEVER', 'dozee'),
    ('wise', 'Wise', 'MID_TIER_PRODUCT', 'https://careers.smartrecruiters.com/Wise', 'SMARTRECRUITERS', 'wise'),
    ('ptc', 'PTC', 'MID_TIER_PRODUCT', 'https://www.ptc.com/en/careers', 'WORKDAY', 'ptc|wd1|PTC'),
    ('sanofi', 'Sanofi', 'MID_TIER_PRODUCT', 'https://jobs.sanofi.com/', 'WORKDAY', 'sanofi|wd3|SanofiCareers'),
    ('astrazeneca', 'AstraZeneca', 'MID_TIER_PRODUCT', 'https://astrazeneca.eightfold.ai/careers', 'EIGHTFOLD', 'astrazeneca.eightfold.ai|astrazeneca.com'),
    ('unilever', 'Unilever', 'MID_TIER_PRODUCT', 'https://careers.unilever.com/', 'WORKDAY', 'unilever|wd3|Unilever_Experienced_Professionals'),

    ('thomson-reuters', 'Thomson Reuters', 'SERVICE_BASED', 'https://careers.thomsonreuters.com/', 'WORKDAY', 'thomsonreuters|wd5|External_Career_Site'),
    ('barclays', 'Barclays', 'SERVICE_BASED', 'https://search.jobs.barclays/', 'WORKDAY', 'barclays|wd3|External_Career_Site_Barclays'),
    ('invesco', 'Invesco', 'SERVICE_BASED', 'https://careers.invesco.com/', 'WORKDAY', 'invesco|wd1|IVZ'),
    ('blackrock', 'BlackRock', 'SERVICE_BASED', 'https://careers.blackrock.com/', 'WORKDAY', 'blackrock|wd1|BlackRock_Professional'),
    ('vodafone', 'Vodafone', 'SERVICE_BASED', 'https://jobs.vodafone.com/careers', 'EIGHTFOLD', 'jobs.vodafone.com|vodafone.com'),
    ('morgan-stanley', 'Morgan Stanley', 'SERVICE_BASED', 'https://morganstanley.eightfold.ai/careers', 'EIGHTFOLD', 'morganstanley.eightfold.ai|morganstanley.com')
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
  'SUPPORTED'::"PortalStatus",
  catalog.provider::"PortalProvider",
  catalog.provider_key
FROM catalog
JOIN companies ON companies."slug" = catalog.slug
ON CONFLICT ("canonicalUrl") DO UPDATE
  SET "companyId" = EXCLUDED."companyId",
      "status" = EXCLUDED."status",
      "provider" = EXCLUDED."provider",
      "providerKey" = EXCLUDED."providerKey";
