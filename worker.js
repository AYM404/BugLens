import { handleApi } from './api.js'
import { pagesUrl } from './src/deployment.js'

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/api/')) return handleApi(request)
    // The bundled offline compilers exceed the single-asset limit.
    if (pathname === '/BugLens-offline.zip')
      return Response.redirect(pagesUrl + 'BugLens-offline.zip', 302)
    return env.ASSETS.fetch(request)
  },
}
