// www.rpy3.com -> rpy3.com, keeping path and query (301).
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = 'https:';
    url.hostname = 'rpy3.com';
    url.port = '';
    return Response.redirect(url.toString(), 301);
  },
};
