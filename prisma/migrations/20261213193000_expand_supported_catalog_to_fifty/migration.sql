WITH catalog (slug, name, category, url, provider, provider_key) AS (
  VALUES
    ('micron', 'Micron', 'TOP_PRODUCT', 'https://careers.micron.com/', 'WORKDAY', 'micron|wd1|External'),
    ('cadence', 'Cadence', 'MID_TIER_PRODUCT', 'https://www.cadence.com/en_US/home/company/life-at-cadence/careers.html', 'WORKDAY', 'cadence|wd1|External_Careers'),
    ('paytm', 'Paytm', 'MID_TIER_PRODUCT', 'https://paytm.com/careers', 'LEVER', 'paytm'),
    ('inmobi', 'InMobi', 'MID_TIER_PRODUCT', 'https://www.inmobi.com/company/careers', 'GREENHOUSE', 'inmobi'),
    ('zeta', 'Zeta', 'MID_TIER_PRODUCT', 'https://www.zeta.tech/in/careers', 'LEVER', 'zeta'),
    ('highradius', 'HighRadius', 'MID_TIER_PRODUCT', 'https://www.highradius.com/careers/', 'GREENHOUSE', 'highradius'),
    ('groww', 'Groww', 'MID_TIER_PRODUCT', 'https://groww.in/careers', 'GREENHOUSE', 'groww'),
    ('sarvam-ai', 'Sarvam AI', 'MID_TIER_PRODUCT', 'https://www.sarvam.ai/careers', 'ASHBY', 'sarvam'),
    ('tekion', 'Tekion', 'MID_TIER_PRODUCT', 'https://tekion.com/careers', 'ASHBY', 'tekion'),
    ('startek', 'Startek', 'SERVICE_BASED', 'https://www.startek.com/careers', 'ORACLE', 'fa-evuf-saasfaprod1.fa.ocs.oraclecloud.com|CX_1|https://fa-evuf-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1'),
    ('synechron', 'Synechron', 'SERVICE_BASED', 'https://www.synechron.com/careers', 'WORKDAY', 'synechron|wd1|SynechronCareers'),
    ('hpe', 'HPE', 'SERVICE_BASED', 'https://careers.hpe.com/', 'WORKDAY', 'hpe|wd5|Jobsathpe'),
    ('gartner', 'Gartner', 'SERVICE_BASED', 'https://jobs.gartner.com/', 'WORKDAY', 'gartner|wd5|EXT'),
    ('nielseniq', 'NielsenIQ', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/NielsenIQ', 'SMARTRECRUITERS', 'NielsenIQ'),
    ('experian', 'Experian', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Experian', 'SMARTRECRUITERS', 'Experian'),
    ('citi', 'Citi', 'SERVICE_BASED', 'https://jobs.citi.com/', 'WORKDAY', 'citi|wd5|2'),
    ('jpmorgan-chase', 'JPMorgan Chase', 'SERVICE_BASED', 'https://www.jpmorganchase.com/careers', 'ORACLE', 'jpmc.fa.oraclecloud.com|CX_1001|https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001'),
    ('mastercard', 'Mastercard', 'SERVICE_BASED', 'https://careers.mastercard.com/', 'WORKDAY', 'mastercard|wd1|CorporateCareers'),
    ('sp-global', 'S&P Global', 'SERVICE_BASED', 'https://careers.spglobal.com/', 'WORKDAY', 'spgi|wd5|SPGI_Careers'),
    ('ntt-global-data-centers', 'NTT Global Data Centers', 'SERVICE_BASED', 'https://careers.nttdata.com/', 'WORKDAY', 'nttglobaldatacenters|wd501|External')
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
