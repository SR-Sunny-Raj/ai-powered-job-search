export type HostedAtsEntry = {
  prefix: string;
  hostPatterns: readonly string[];
  pathPattern?: RegExp;
};

export const HOSTED_ATS_REGISTRY: readonly HostedAtsEntry[] = [
  { prefix: 'keka', hostPatterns: ['.keka.com'] },
  { prefix: 'gem', hostPatterns: ['jobs.gem.com'] },
  { prefix: 'join', hostPatterns: ['join.com'], pathPattern: /^\/companies\/[^/]+/i },
  { prefix: 'homerun', hostPatterns: ['.homerun.co'] },
  { prefix: 'trakstar', hostPatterns: ['.hire.trakstar.com'] },
  { prefix: 'brassring', hostPatterns: ['.brassring.com'] },
  { prefix: 'jobadder', hostPatterns: ['.jobadder.com'] },
  { prefix: 'ceipal', hostPatterns: ['.ceipal.com', '.ceipal.in'] },
  { prefix: 'greythr', hostPatterns: ['.greythr.com'] },
  { prefix: 'zwayam', hostPatterns: ['.zwayam.com'] },
  { prefix: 'skillate', hostPatterns: ['.skillate.com'] },
  { prefix: 'turbohire', hostPatterns: ['.turbohire.co'] },
  { prefix: 'pyjamahr', hostPatterns: ['.pyjamahr.com'] },
  { prefix: 'kula', hostPatterns: ['jobs.kula.ai', '.kula.ai'] },
  { prefix: 'param', hostPatterns: ['.param.ai'] },
  { prefix: 'talview', hostPatterns: ['.talview.com'] },
  { prefix: 'mettl', hostPatterns: ['.mettl.com'] },
  { prefix: 'hirexp', hostPatterns: ['.hirexp.com'] },
  { prefix: 'recruiteze', hostPatterns: ['.recruiteze.com'] },
  { prefix: 'recruiterflow', hostPatterns: ['.recruiterflow.com'] },
  { prefix: 'vincere', hostPatterns: ['.vincere.io'] },
  { prefix: 'bullhorn', hostPatterns: ['.bullhornstaffing.com', '.bullhorn.com'] },
  { prefix: 'jobdiva', hostPatterns: ['.jobdiva.com'] },
  { prefix: 'avature', hostPatterns: ['.avature.net'] },
  { prefix: 'phenom', hostPatterns: ['.phenompeople.com'] },
  { prefix: 'clinchtalent', hostPatterns: ['.clinchtalent.com'] },
  { prefix: 'jibe', hostPatterns: ['.jibeapply.com'] },
  { prefix: 'radancy', hostPatterns: ['.radancy.com'] },
  { prefix: 'gr8people', hostPatterns: ['.gr8people.com'] },
  { prefix: 'pageup', hostPatterns: ['.pageuppeople.com'] },
  { prefix: 'ultipro', hostPatterns: ['.ultipro.com', '.ukg.com'] },
  { prefix: 'dayforce', hostPatterns: ['.dayforcehcm.com'] },
  { prefix: 'adp', hostPatterns: ['workforcenow.adp.com', 'myjobs.adp.com'] },
  { prefix: 'paycor', hostPatterns: ['.paycor.com', 'recruitingbypaycor.com'] },
  { prefix: 'paylocity', hostPatterns: ['recruiting.paylocity.com'] },
  { prefix: 'paycom', hostPatterns: ['.paycomonline.net'] },
  { prefix: 'isolved', hostPatterns: ['.isolvedhire.com'] },
  { prefix: 'applicantpro', hostPatterns: ['.applicantpro.com'] },
  { prefix: 'hireology', hostPatterns: ['careers.hireology.com', '.hireology.com'] },
  { prefix: 'newton', hostPatterns: ['.newtonsoftware.com'] },
  { prefix: 'clearcompany', hostPatterns: ['.clearcompany.com'] },
  { prefix: 'jobscore', hostPatterns: ['careers.jobscore.com', '.jobscore.com'] },
  { prefix: 'applicantmanager', hostPatterns: ['.theapplicantmanager.com'] },
  { prefix: 'csod', hostPatterns: ['.csod.com'] },
  { prefix: 'silkroad', hostPatterns: ['.silkroad.com'] },
  { prefix: 'healthcaresource', hostPatterns: ['.healthcaresource.com'] },
  { prefix: 'neogov', hostPatterns: ['governmentjobs.com', '.neogov.com'] },
  { prefix: 'schoolspring', hostPatterns: ['.schoolspring.com'] },
  { prefix: 'interfolio', hostPatterns: ['apply.interfolio.com'] },
  { prefix: 'higherme', hostPatterns: ['app.higherme.com', '.higherme.com'] },
  { prefix: 'snagajob', hostPatterns: ['.snagajob.com'] },
  { prefix: 'paradox', hostPatterns: ['.paradox.ai'] },
  { prefix: 'harri', hostPatterns: ['.harri.com'] },
  { prefix: 'fountain', hostPatterns: ['web.fountain.com', '.fountain.com'] },
  { prefix: 'talentreef', hostPatterns: ['.talentreef.com'] },
  { prefix: 'snaphunt', hostPatterns: ['snaphunt.com'], pathPattern: /^\/companies\//i },
  { prefix: 'cutshort', hostPatterns: ['cutshort.io'], pathPattern: /^\/company\//i },
  { prefix: 'wellfound', hostPatterns: ['wellfound.com'], pathPattern: /^\/company\/[^/]+\/jobs/i },
  { prefix: 'workatastartup', hostPatterns: ['workatastartup.com'] },
  { prefix: 'otta', hostPatterns: ['app.otta.com', 'welcome.otta.com'], pathPattern: /^\/companies\//i },
  { prefix: 'wttj', hostPatterns: ['welcometothejungle.com'], pathPattern: /^\/(?:en|fr|es|de)\/companies\//i },
  { prefix: 'cord', hostPatterns: ['cord.co'] },
  { prefix: 'hired', hostPatterns: ['hired.com'], pathPattern: /^\/companies\//i },
  { prefix: 'builtin', hostPatterns: ['builtin.com'], pathPattern: /^\/company\//i },
  { prefix: 'deel', hostPatterns: ['jobs.deel.com'] },
  { prefix: 'oyster', hostPatterns: ['oysterhr.com'] },
  { prefix: 'hibob', hostPatterns: ['.hibob.com'] },
  { prefix: 'factorial', hostPatterns: ['.factorialhr.com'] },
  { prefix: 'kenjo', hostPatterns: ['.kenjo.io'] },
  { prefix: 'talentech', hostPatterns: ['.talentech.com'] },
  { prefix: 'reachmee', hostPatterns: ['.reachmee.com'] },
  { prefix: 'varbi', hostPatterns: ['.varbi.com'] },
  { prefix: 'softgarden', hostPatterns: ['.softgarden.io'] },
  { prefix: 'prescreen', hostPatterns: ['.prescreen.io'] },
  { prefix: 'compleet', hostPatterns: ['.compleet.io'] },
  { prefix: 'otys', hostPatterns: ['.otys.com'] },
  { prefix: 'talentlink', hostPatterns: ['.lumesse.com', '.talentlink.com'] },
];

const HOSTED_ATS_PREFIXES = new Set(
  HOSTED_ATS_REGISTRY.map((entry) => entry.prefix),
);

export function matchHostedAtsPrefix(url: URL): string | null {
  const host = url.hostname.toLocaleLowerCase();

  for (const entry of HOSTED_ATS_REGISTRY) {
    const matchesHost = entry.hostPatterns.some((pattern) =>
      pattern.startsWith('.') ? host.endsWith(pattern) : host === pattern,
    );
    if (!matchesHost) {
      continue;
    }
    if (entry.pathPattern && !entry.pathPattern.test(url.pathname)) {
      continue;
    }
    return entry.prefix;
  }

  return null;
}

export function isHostedAtsProviderKey(providerKey: string): boolean {
  const colonIndex = providerKey.indexOf(':');
  if (colonIndex <= 0) {
    return false;
  }

  const prefix = providerKey.slice(0, colonIndex);
  return prefix === 'taleo' || HOSTED_ATS_PREFIXES.has(prefix);
}
