WITH catalog (slug, name, category, url, provider, provider_key) AS (
  VALUES
    ('alten', 'ALTEN', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/ALTEN', 'SMARTRECRUITERS', 'ALTEN'),
    ('devoteam', 'Devoteam', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Devoteam', 'SMARTRECRUITERS', 'Devoteam'),
    ('sopra-steria', 'Sopra Steria', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/SopraSteria1', 'SMARTRECRUITERS', 'SopraSteria1'),
    ('alorica', 'Alorica', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Alorica', 'SMARTRECRUITERS', 'Alorica'),
    ('ttec', 'TTEC', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/TTEC', 'SMARTRECRUITERS', 'TTEC'),
    ('expeditors', 'Expeditors', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Expeditors', 'SMARTRECRUITERS', 'Expeditors'),
    ('equal-experts', 'Equal Experts', 'SERVICE_BASED', 'https://boards.greenhouse.io/equalexperts', 'GREENHOUSE', 'equalexperts'),
    ('turing', 'Turing', 'SERVICE_BASED', 'https://boards.greenhouse.io/turing', 'GREENHOUSE', 'turing'),
    ('valtech', 'Valtech', 'SERVICE_BASED', 'https://boards.greenhouse.io/valtech', 'GREENHOUSE', 'valtech'),
    ('monks', 'Monks', 'SERVICE_BASED', 'https://boards.greenhouse.io/monks', 'GREENHOUSE', 'monks'),
    ('andela', 'Andela', 'SERVICE_BASED', 'https://jobs.ashbyhq.com/andela', 'ASHBY', 'andela'),
    ('ericsson', 'Ericsson', 'SERVICE_BASED', 'https://ericsson.eightfold.ai/careers', 'EIGHTFOLD', 'ericsson.eightfold.ai|ericsson.com'),
    ('amdocs', 'Amdocs', 'SERVICE_BASED', 'https://amdocs.eightfold.ai/careers', 'EIGHTFOLD', 'amdocs.eightfold.ai|amdocs.com'),
    ('leidos', 'Leidos', 'SERVICE_BASED', 'https://leidos.wd5.myworkdayjobs.com/External', 'WORKDAY', 'leidos|wd5|External'),
    ('aig', 'AIG', 'SERVICE_BASED', 'https://aig.wd1.myworkdayjobs.com/aig', 'WORKDAY', 'aig|wd1|aig'),

    ('scale-ai', 'Scale AI', 'MID_TIER_PRODUCT', 'https://boards.greenhouse.io/scaleai', 'GREENHOUSE', 'scaleai'),
    ('canonical', 'Canonical', 'MID_TIER_PRODUCT', 'https://boards.greenhouse.io/canonical', 'GREENHOUSE', 'canonical'),
    ('gitlab', 'GitLab', 'MID_TIER_PRODUCT', 'https://boards.greenhouse.io/gitlab', 'GREENHOUSE', 'gitlab'),
    ('elastic', 'Elastic', 'MID_TIER_PRODUCT', 'https://boards.greenhouse.io/elastic', 'GREENHOUSE', 'elastic'),
    ('cloudflare', 'Cloudflare', 'MID_TIER_PRODUCT', 'https://boards.greenhouse.io/cloudflare', 'GREENHOUSE', 'cloudflare'),
    ('datadog', 'Datadog', 'MID_TIER_PRODUCT', 'https://boards.greenhouse.io/datadog', 'GREENHOUSE', 'datadog'),
    ('twilio', 'Twilio', 'MID_TIER_PRODUCT', 'https://boards.greenhouse.io/twilio', 'GREENHOUSE', 'twilio'),
    ('figma', 'Figma', 'TOP_PRODUCT', 'https://boards.greenhouse.io/figma', 'GREENHOUSE', 'figma'),
    ('stripe', 'Stripe', 'TOP_PRODUCT', 'https://boards.greenhouse.io/stripe', 'GREENHOUSE', 'stripe')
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
