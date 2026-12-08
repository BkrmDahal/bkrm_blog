// Site settings for rpy3.com. Posts and pages live in content/, tools in content/tools.json.

export default {
  url: 'https://rpy3.com',
  title: 'Bikram Dahal (Bkrm)',
  wordmark: 'rpy3',
  description: 'Writing and small tools by Bikram Dahal: notes on data, deployment and AI tooling, plus the Mac apps built along the way.',
  headline: 'I like building things and solving problems.',
  since: 2020,
  menu: [
    { label: 'Writing', path: '/#writing' },
    { label: 'Tools', path: '/tools/' },
    { label: 'About', path: '/pages/about/' },
    { label: 'Contact', path: '/pages/contacts/' }
  ],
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
  },
  // Open-source work shown on the home page. Name, GitHub repo, one line.
  projects: [
    { name: 'Flow', repo: 'BkrmDahal/flow', what: 'Native macOS command center: agentic AI chat plus push-to-talk dictation, local or cloud LLMs.' },
    { name: 'Sonara', repo: 'BkrmDahal/Sonara', what: 'Chrome extension to save articles, extract clean text and listen with AI text-to-speech.' },
    { name: 'Send to Kindle', repo: 'BkrmDahal/Send-to-Kindle-Chrome-Extension', what: 'Chrome extension that sends any article to your Kindle.' },
    { name: 'cli-chatgpt', repo: 'BkrmDahal/cli-chatgpt', what: 'Call the ChatGPT API from the terminal with a query and system context.' },
    { name: 'nepse', repo: 'BkrmDahal/nepse', what: 'Pull data from NEPSE, the Nepal Stock Exchange.' }
  ]
};
