/* BSH Technologies · Sanity job data client (browser, no bundler)
   Pure data layer: queries, parameter encoding and formatting only.
   Rendering lives in the pages that load this file (career.html,
   job-detail.html), which build DOM with textContent, never HTML strings. */

const SANITY_CONFIG = {
  projectId: 'w38otuoh', // BSH Technologies Sanity project
  dataset: 'production',
  useCdn: true,
  apiVersion: '2023-10-01'
}

const DEFAULT_APPLICATION_URL = '/internship-application'

const JOB_TYPE_LABELS = {
  internship: 'Internship',
  fulltime: 'Full-time',
  parttime: 'Part-time',
  contract: 'Contract'
}

// Fields requested for every job (unchanged from the original queries)
const JOB_FIELDS = `
  _id,
  title,
  "slug": slug.current,
  description,
  requirements,
  eligibility,
  skills,
  location,
  duration,
  jobType,
  applicationUrl,
  featured,
  publishedAt
`

const sanityClient = {
  /**
   * Run a GROQ query. GROQ params are sent as `$name` with JSON-encoded
   * values, as the Sanity HTTP API requires.
   * Throws on network or API errors so callers can show an error state.
   * @param {string} query
   * @param {Record<string, unknown>} [params]
   */
  async fetch(query, params = {}) {
    const url = `https://${SANITY_CONFIG.projectId}.api.sanity.io/v${SANITY_CONFIG.apiVersion}/data/query/${SANITY_CONFIG.dataset}`
    const search = new URLSearchParams({ query })
    Object.keys(params).forEach((key) => {
      search.set(`$${key}`, JSON.stringify(params[key]))
    })

    const response = await fetch(`${url}?${search.toString()}`, {
      headers: { Accept: 'application/json' }
    })
    if (!response.ok) {
      throw new Error(`Sanity API error: ${response.status}`)
    }
    const data = await response.json()
    return data.result
  }
}

function asText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function asTextList(value) {
  return Array.isArray(value) ? value.map(asText).filter(Boolean) : []
}

const jobAPI = {
  /** All published, unexpired jobs: featured first, newest first. */
  async getAllActiveJobs() {
    const query = `*[_type == "jobOpportunity" && isActive == true && (!defined(expiresAt) || expiresAt > now())] | order(featured desc, publishedAt desc) {${JOB_FIELDS}}`
    const result = await sanityClient.fetch(query)
    return Array.isArray(result) ? result : []
  },

  /** One published job by slug, formatted; null when it does not exist. */
  async getJobBySlug(slug) {
    const query = `*[_type == "jobOpportunity" && slug.current == $slug && isActive == true][0] {${JOB_FIELDS}}`
    const job = await sanityClient.fetch(query, { slug })
    return job ? jobAPI.formatJob(job) : null
  },

  /** Normalise a raw Sanity document into plain, display-ready strings. */
  formatJob(job) {
    const published = job.publishedAt ? new Date(job.publishedAt) : null
    const hasDate = published && !Number.isNaN(published.getTime())
    return {
      id: asText(job._id),
      title: asText(job.title),
      slug: asText(job.slug),
      description: asText(job.description),
      requirements: asTextList(job.requirements),
      eligibility: asText(job.eligibility),
      skills: asTextList(job.skills),
      location: asText(job.location),
      duration: asText(job.duration),
      jobType: asText(job.jobType),
      jobTypeLabel: jobAPI.getJobTypeLabel(job.jobType),
      applicationUrl: asText(job.applicationUrl) || DEFAULT_APPLICATION_URL,
      isFeatured: job.featured === true,
      publishedAt: hasDate ? published.toISOString() : '',
      publishedDate: hasDate
        ? published.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
        : ''
    }
  },

  getJobTypeLabel(jobType) {
    return JOB_TYPE_LABELS[jobType] || asText(jobType)
  },

  isRemotePosition(location) {
    return typeof location === 'string' && location.toLowerCase().includes('remote')
  },

  getLocationBadge(location) {
    if (jobAPI.isRemotePosition(location)) return 'Remote'
    return asText(location) || 'Remote'
  }
}
