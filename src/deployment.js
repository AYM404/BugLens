export const workerUrl = 'https://buglens.aym9649.workers.dev/'
export const pagesUrl = 'https://aym404.github.io/BugLens/'
export const projectUrl = 'https://unpodhetajwwnnybgaay.supabase.co'
export function apiUrl(path, origin) {
  return new URL(path, origin === new URL(pagesUrl).origin ? workerUrl : origin)
    .href
}
