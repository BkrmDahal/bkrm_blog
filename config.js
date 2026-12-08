// Site settings for rpy3.com. Posts and pages live in content/, tools in content/tools.json.

export default {
  url: 'https://rpy3.com',
  title: 'Bikram Dahal (Bkrm)',
  wordmark: 'rpy3',
  // The home page's <title> and the site-wide description (search results, link previews).
  homeTitle: 'Bikram Dahal (Bkrm) · Products, writing and Mac tools',
  description: 'Bikram Dahal (Bkrm) builds Docsumo, attest_tag and Attest Law, writes the Notes from a CTO newsletter, and makes small Mac tools.',
  // Default link-preview image (1200×630).
  socialImage: '/social.png',
  // Head title, description and schema.org type for the markdown pages.
  pageMeta: {
    'about.md': {
      title: 'About Bikram Dahal (Bkrm)',
      description: 'About Bikram Dahal (Bkrm): builder of Docsumo, attest_tag and Attest Law, author of the Notes from a CTO newsletter, and maker of small Mac tools.',
      type: 'AboutPage'
    },
    'contacts.md': {
      title: 'Contact Bikram Dahal (Bkrm)',
      description: 'Contact Bikram Dahal (Bkrm) by email, on GitHub, LinkedIn or X, or subscribe to the Notes from a CTO newsletter and the rpy3 RSS feed.',
      type: 'ContactPage'
    }
  },
  headline: 'I like building things and solving problems.',
  since: 2020,
  // Footer copyright runs to this year, or to the current year once that is later.
  copyrightTo: 2027,
  menu: [
    { label: 'Products', path: '/#products' },
    { label: 'Notes from a CTO', path: '/#notes' },
    { label: 'Writing', path: '/#writing' },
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
