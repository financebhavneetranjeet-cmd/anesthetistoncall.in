declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    MSG91_AUTH_KEY?: string;
    MSG91_TEMPLATE_ID?: string;
    GOOGLE_MAPS_API_KEY?: string;
    ADMIN_EMAILS?: string;
  }
}
