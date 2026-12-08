// Site settings for rpy3.com. Posts and pages live in content/, tools in content/tools.json.

export default {
  url: 'https://rpy3.com',
  title: 'Bikram Dahal (Bkrm)',
  wordmark: 'rpy3',
  description: 'Writing and small tools by Bikram Dahal: notes on data, deployment and AI tooling, plus the Mac apps built along the way.',
  headline: 'I like building things and solving problems.',
  since: 2020,
  // Footer copyright runs to this year, or to the current year once that is later.
  copyrightTo: 2027,
  menu: [
    { label: 'Products', path: '/#products' },
    { label: 'Writing', path: '/#writing' },
    { label: 'Notes from a CTO', path: '/#notes' },
    { label: 'Tools', path: '/tools/' },
    { label: 'Contact', path: '/pages/contacts/' }
  ],
  // The newsletter on Substack. Latest issues are read from its feed at build time.
  newsletter: {
    name: 'Notes from a CTO',
    url: 'https://bkrm.substack.com',
    subscribe: 'https://bkrm.substack.com/subscribe',
    feed: 'https://bkrm.substack.com/feed',
    blurb: 'A short rundown of the most relevant tech, programming and SaaS resources I explored lately. Things I would share with my 20-something self.',
    show: 5
  },
  author: {
    name: 'Bikram Dahal',
    photo: '/photo.png',
    bio: 'I like building things and solving problems.',
    contacts: {
      email: 'bkrm.dahal@gmail.com',
      github: 'BkrmDahal',
      linkedin: 'bikramdahal',
      twitter: 'BkrmDahal'
    }
  }
};
