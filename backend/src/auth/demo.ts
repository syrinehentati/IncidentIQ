import { DEMO_EMAIL_DOMAIN } from '../users/users.service';

export const DEMO_GROUPS = [
  {
    name: 'Auth & Identity',
    description:
      'Login, SSO/SAML, tokens, certificates, licensing and access problems.',
    categories: ['authentication'],
  },
  {
    name: 'Connectivity & Telematics',
    description:
      'Vehicle connectivity: MQTT, SMS wake-up, OTA delivery, charging-station links, networking and load balancers.',
    categories: ['network'],
  },
  {
    name: 'Platform & Performance',
    description:
      'Backend services, databases, queues, batch jobs, crashes, configuration and performance.',
    categories: ['performance', 'crash', 'configuration', 'other'],
  },
];

export const DEMO_PERSONAS = [
  {
    key: 'admin',
    name: 'Alex Admin',
    role: 'admin' as const,
    groups: DEMO_GROUPS.map((g) => g.name),
    blurb: 'Sees every ticket and manages users and groups',
  },
  {
    key: 'connectivity',
    name: 'Noor Connectivity',
    role: 'agent' as const,
    groups: ['Connectivity & Telematics'],
    blurb: 'Agent in Connectivity & Telematics: sees only that team’s tickets',
  },
  {
    key: 'identity',
    name: 'Sam Identity',
    role: 'agent' as const,
    groups: ['Auth & Identity'],
    blurb: 'Agent in Auth & Identity: sees only that team’s tickets',
  },
];

export const demoEmail = (key: string) => `${key}${DEMO_EMAIL_DOMAIN}`;

export const isDemoMode = () => process.env.DEMO_MODE === 'true';
