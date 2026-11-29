import { siteConfig, type AboutPage, type SiteConfig } from '@/lib/site.config';

/** The About copy the template ships, used when `siteConfig.about` is not set. */
function defaultAbout(name: string): AboutPage {
  return {
    eyebrow: 'Our story',
    title: 'We’re building the tools we always wished we had.',
    body: [
      `${name} started with a simple frustration: launching something great took far too long. Too many tools, too much glue, too little time to focus on what matters.`,
      `So we set out to build a platform that gets out of your way — beautifully designed, fast by default, and ready the moment you are. Today, teams of every size use ${name} to ship faster and grow with confidence.`
    ],
    values: [
      {
        title: 'Customer obsessed',
        description: 'Every decision starts with the people we serve.'
      },
      {
        title: 'Ship with craft',
        description: 'We sweat the details so the experience feels effortless.'
      },
      {
        title: 'Move fast, stay kind',
        description: 'Speed and empathy are not a trade-off — they compound.'
      }
    ]
  };
}

/** The About page copy: `config.about` when set, else the built-in story. */
export function getAbout(config: SiteConfig = siteConfig): AboutPage {
  return config.about ?? defaultAbout(config.name);
}
