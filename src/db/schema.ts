/**
 * Database Schema for Nazaara Live Events Platform
 * 
 * This schema defines the core data structures for managing events, venues, and artists
 * for the Nazaara Live music and events company. The design prioritizes:
 * - Data normalization to prevent duplication
 * - Efficient querying with strategic indexes  
 * - Proper relationships between entities
 * - Scalability for future growth
 */

import { 
  pgTable, 
  serial, 
  text, 
  varchar, 
  boolean,
  timestamp, 
  integer,
  primaryKey,
  index
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

/**
 * VENUES TABLE
 * 
 * Stores information about event venues. Venues are normalized into their own table
 * since the same venue (e.g., Fortune Sound Club) hosts multiple events.
 * This prevents data duplication and ensures consistency.
 */
export const venues = pgTable("venues", {
  // Primary identifier
  id: serial("id").primaryKey(),
  
  // URL-friendly identifier
  slug: varchar("slug", { length: 255 }).notNull().unique(), // e.g., "fortune-sound-club"
  
  // Basic venue information
  name: varchar("name", { length: 255 }).notNull(), // e.g., "Fortune Sound Club"
  description: text("description"), // Two-sentence venue description for marketing
  
  // Location details
  address: text("address"), // Full physical address
  addressUrl: text("address_url"), // Google Maps or directions URL
  city: varchar("city", { length: 100 }).notNull(), // e.g., "Vancouver"
  country: varchar("country", { length: 100 }).notNull(), // e.g., "Canada"
  
  // Media assets
  images: text("images").array(), // Array of venue image URLs for showcasing
  imageKeys: text("image_keys").array(), // Array of UploadThing file keys for deletion management
  
  // Audit timestamps
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    // Indexes for common query patterns
    slugIdx: index("venue_slug_idx").on(table.slug), // Route lookup by slug
    nameIdx: index("venue_name_idx").on(table.name), // Search by venue name
    cityIdx: index("venue_city_idx").on(table.city), // Filter events by city
  };
});

/**
 * ARTISTS TABLE
 * 
 * Stores artist profiles and social media links. Artists are normalized to avoid
 * duplication when the same artist performs at multiple events (e.g., Shalv appears
 * in multiple lineups). The unique constraint on name prevents duplicate entries.
 */
export const artists = pgTable("artists", {
  // Primary identifier
  id: serial("id").primaryKey(),
  
  // URL-friendly identifier
  slug: varchar("slug", { length: 255 }).notNull().unique(), // e.g., "yasmina", "aj-wavy"
  
  // Artist identity - unique constraint prevents duplicates
  name: varchar("name", { length: 255 }).notNull().unique(), // e.g., "Yasmina", "AJ WAVY"
  
  // Social media presence
  instagram: varchar("instagram", { length: 100 }), // Instagram handle (without @)
  soundcloud: varchar("soundcloud", { length: 100 }), // SoundCloud username
  
  // Media assets
  image: text("image"), // Artist profile image URL

  // Alumni wall — manual toggle from the admin artists grid.
  // Column added manually in Neon on 2026-07-20 (ALTER TABLE artists
  // ADD COLUMN is_alumni boolean NOT NULL DEFAULT false); kept in sync
  // here so future drizzle-kit push/generate runs see the same shape.
  isAlumni: boolean("is_alumni").default(false).notNull(),

  // Audit timestamps
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    // Index for artist search and lookup
    slugIdx: index("artist_slug_idx").on(table.slug), // Route lookup by slug
    nameIdx: index("artist_name_idx").on(table.name),
  };
});

/**
 * EVENTS TABLE
 * 
 * Core events table storing all event information. Each event references a venue
 * through a foreign key relationship. Artist lineups are handled through the
 * junction table to support multiple artists per event.
 */
export const events = pgTable("events", {
  // Primary identifier
  id: serial("id").primaryKey(),
  
  // Event identity and routing
  slug: varchar("slug", { length: 255 }).notNull().unique(), // URL-friendly identifier
  
  // Event branding and content
  title: varchar("title", { length: 255 }).notNull(), // e.g., "NAZAARA", "Back 2 School with AJ Wavy"
  tagline: varchar("tagline", { length: 255 }), // e.g., "Live In Vancouver", "An All White Retro Affair"
  description: text("description"), // Full marketing description with formatting
  
  // Date and time information
  startTime: timestamp("start_time").notNull(), // Event start date and time
  endTime: timestamp("end_time").notNull(), // Event end date and time
  
  // Venue relationship
  // Foreign key to venues table - ensures referential integrity
  // When venue is deleted, this field is set to null
  venueId: integer("venue_id").references(() => venues.id, { onDelete: "set null" }),
  
  // Media and external links
  image: text("image"), // Event poster/promotional image URL from UploadThing
  imageKey: text("image_key"), // UploadThing file key for deletion management
  ticketUrl: text("ticket_url"), // External ticket purchasing link
  
  // Tour support
  isTour: boolean("is_tour").default(false).notNull(), // Whether this event represents a tour with multiple stops
  
  // Publishing status
  isPublished: boolean("is_published").default(false).notNull(), // Whether event is visible to public
  
  // Audit timestamps
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    // Strategic indexes for common query patterns
    slugIdx: index("event_slug_idx").on(table.slug), // Route lookup by slug
    startTimeIdx: index("event_start_time_idx").on(table.startTime), // Sort by date, filter upcoming
  };
});

/**
 * EVENTS_ARTISTS JUNCTION TABLE
 * 
 * Manages the many-to-many relationship between events and artists.
 * Each event can have multiple artists, and each artist can perform at multiple events.
 * 
 * The orderIndex field maintains the lineup order for proper display
 * (e.g., headliner first, supporting acts in specific sequence).
 * 
 * Cascade deletes ensure data integrity - if an event or artist is deleted,
 * the corresponding junction records are automatically removed.
 */
export const eventsArtists = pgTable("events_artists", {
  // Foreign key relationships with cascade delete
  eventId: integer("event_id").references(() => events.id, { onDelete: "cascade" }).notNull(),
  artistId: integer("artist_id").references(() => artists.id, { onDelete: "cascade" }).notNull(),
  
  // Lineup ordering - 0 for headliner, 1+ for supporting acts
  orderIndex: integer("order_index").default(0), 
  
  // Creation timestamp for audit trail
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  // Composite primary key prevents duplicate artist-event pairs
  pk: primaryKey({ columns: [table.eventId, table.artistId] }),
  
  // Indexes for efficient relationship queries
  eventIdx: index("events_artists_event_idx").on(table.eventId), // Find artists for an event
  artistIdx: index("events_artists_artist_idx").on(table.artistId), // Find events for an artist
}));

/**
 * EVENT_STOPS TABLE
 * 
 * Stores per-stop data for tour events. Each stop can optionally reference a venue
 * or just provide city/country for TBA locations. Ordering is controlled via
 * orderIndex to allow explicit sequencing across stops.
 */
export const eventStops = pgTable("event_stops", {
  // Primary identifier
  id: serial("id").primaryKey(),
  
  // Foreign key to events - cascade delete removes stops when event deleted
  eventId: integer("event_id").references(() => events.id, { onDelete: "cascade" }).notNull(),
  
  // Location details (optional venue, but city/country required for display)
  city: varchar("city", { length: 100 }).notNull(),
  country: varchar("country", { length: 100 }).notNull(),
  venueId: integer("venue_id").references(() => venues.id, { onDelete: "set null" }),
  
  // Date and time for the specific stop
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time").notNull(),
  
  // Optional per-stop ticket URL
  ticketUrl: text("ticket_url"),
  
  // Display ordering across stops (0 = first)
  orderIndex: integer("order_index").default(0),
  
  // Audit timestamp
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  // Indexes for efficient queries and ordering
  eventIdx: index("event_stops_event_idx").on(table.eventId),
  startTimeIdx: index("event_stops_start_time_idx").on(table.startTime),
  cityIdx: index("event_stops_city_idx").on(table.city),
}));

/**
 * GALLERIES TABLE
 * 
 * Stores gallery information for photo collections. Each gallery can contain
 * multiple images stored in the galleryImages table. This normalized structure
 * allows for flexible image management and future metadata additions.
 */
export const galleries = pgTable("galleries", {
  // Primary identifier
  id: serial("id").primaryKey(),
  
  // URL-friendly identifier
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  
  // Gallery information
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"), // Optional gallery description
  date: timestamp("date").notNull(), // Gallery date (when photos were taken)

  // City tag shown on album cards (so the city doesn't need to live in the
  // title). Column added manually in Neon on 2026-07-20 (ALTER TABLE
  // galleries ADD COLUMN city varchar(100)); kept in sync here.
  city: varchar("city", { length: 100 }),
  
  // Optional designated cover image (URL) - if not set, use first image
  coverImage: text("cover_image"),

  // Review workflow. Photographers (role "editor") create galleries as
  // "pending"; an admin publishes them. Only "published" galleries are public.
  // Columns added manually in Neon on 2026-12-06; existing rows are "published".
  status: varchar("status", { length: 20 }).notNull().default("published"),
  createdBy: text("created_by"), // better-auth user id of whoever created it
  
  // Audit timestamps
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    // Indexes for common query patterns
    slugIdx: index("gallery_slug_idx").on(table.slug),
    dateIdx: index("gallery_date_idx").on(table.date), // For chronological sorting
  };
});

/**
 * GALLERY_IMAGES TABLE
 * 
 * Stores individual images within galleries. This one-to-many relationship
 * allows unlimited images per gallery with individual management capabilities.
 * Images are ordered by orderIndex for display sequencing.
 */
export const galleryImages = pgTable("gallery_images", {
  // Primary identifier
  id: serial("id").primaryKey(),
  
  // Foreign key to galleries table - cascade delete removes images when gallery deleted
  galleryId: integer("gallery_id").references(() => galleries.id, { onDelete: "cascade" }).notNull(),
  
  // Image data
  url: text("url").notNull(), // UploadThing URL for the image
  key: text("key").notNull(), // UploadThing key for deletion management
  
  // Optional metadata
  caption: text("caption"), // Optional image caption for future use
  
  // Display order within the gallery (0 = first)
  orderIndex: integer("order_index").default(0),
  
  // Audit timestamp
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    // Indexes for efficient queries
    galleryIdx: index("gallery_images_gallery_idx").on(table.galleryId),
    orderIdx: index("gallery_images_order_idx").on(table.orderIndex),
  };
});

/**
 * DRIZZLE ORM RELATIONS
 * 
 * These relations define how Drizzle ORM should handle joins and queries
 * between related tables. They enable type-safe querying with automatic
 * joins and proper TypeScript inference.
 */

// Venues can have many events
export const venuesRelations = relations(venues, ({ many }) => ({
  events: many(events),
}));

// Artists can perform at many events (through junction table)
export const artistsRelations = relations(artists, ({ many }) => ({
  eventsArtists: many(eventsArtists),
}));

// Events belong to one venue and can have many artists
export const eventsRelations = relations(events, ({ one, many }) => ({
  // One-to-one relationship with venue
  venue: one(venues, {
    fields: [events.venueId],
    references: [venues.id],
  }),
  // One-to-many relationship with junction table
  eventsArtists: many(eventsArtists),
  // One-to-many relationship with tour stops
  eventStops: many(eventStops),
}));

// Junction table relations to both events and artists
export const eventsArtistsRelations = relations(eventsArtists, ({ one }) => ({
  // Each junction record belongs to one event
  event: one(events, {
    fields: [eventsArtists.eventId],
    references: [events.id],
  }),
  // Each junction record belongs to one artist
  artist: one(artists, {
    fields: [eventsArtists.artistId],
    references: [artists.id],
  }),
}));

// Event stops belong to one event and optionally to one venue
export const eventStopsRelations = relations(eventStops, ({ one }) => ({
  event: one(events, {
    fields: [eventStops.eventId],
    references: [events.id],
  }),
  venue: one(venues, {
    fields: [eventStops.venueId],
    references: [venues.id],
  }),
}));

// Galleries can have many images
export const galleriesRelations = relations(galleries, ({ many }) => ({
  images: many(galleryImages),
}));

// Gallery images belong to one gallery
export const galleryImagesRelations = relations(galleryImages, ({ one }) => ({
  gallery: one(galleries, {
    fields: [galleryImages.galleryId],
    references: [galleries.id],
  }),
}));

/**
 * DJS TABLE
 * 
 * Stores internal DJ profiles for the bookings page. These are Nazaara's
 * own roster of DJs that are featured on the bookings page for private events.
 * Separate from the general artists table to allow for different fields and
 * management workflows specific to internal roster management.
 */
export const djs = pgTable("djs", {
  // Primary identifier
  id: serial("id").primaryKey(),
  
  // URL-friendly identifier
  slug: varchar("slug", { length: 255 }).notNull().unique(), // e.g., "dj-rishi", "dj-priya"
  
  // Basic DJ identity - unique constraint prevents duplicates
  name: varchar("name", { length: 255 }).notNull().unique(), // e.g., "DJ RISHI", "DJ PRIYA"
  
  // DJ-specific branding
  title: varchar("title", { length: 255 }), // e.g., "The Maestro", "The Innovator"
  specialty: varchar("specialty", { length: 255 }), // e.g., "Bollywood & House Fusion"
  experience: varchar("experience", { length: 100 }), // e.g., "15+ Years"
  performances: varchar("performances", { length: 100 }), // e.g., "500+ Events"
  
  // Detailed information
  bio: text("bio"), // Long-form biography for expanded view
  highlights: text("highlights").array(), // Array of career highlights
  
  // Social media presence
  instagram: varchar("instagram", { length: 100 }), // Instagram handle (without @)
  soundcloud: varchar("soundcloud", { length: 100 }), // SoundCloud username
  
  // Media assets
  image: text("image"), // DJ profile image URL from UploadThing
  imageKey: text("image_key"), // UploadThing file key for deletion management
  
  // Management fields
  isActive: boolean("is_active").default(true).notNull(), // Whether DJ is shown on bookings page
  
  // Audit timestamps
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => {
  return {
    // Indexes for common query patterns
    slugIdx: index("dj_slug_idx").on(table.slug), // Route lookup by slug
    nameIdx: index("dj_name_idx").on(table.name), // Search by DJ name
    activeIdx: index("dj_active_idx").on(table.isActive), // Filter active DJs
  };
});

// DJs table relations (standalone table, no relations needed initially)
export const djsRelations = relations(djs, ({ }) => ({
  // No relations initially - standalone table for internal roster
}));

/**
 * SITE_SETTINGS TABLE
 * 
 * Stores global site configuration settings. Uses a singleton pattern with
 * a single row (id=1) that gets updated. This replaces the JSON file approach
 * which doesn't work in read-only serverless environments like Vercel.
 */
export const siteSettings = pgTable("site_settings", {
  // Fixed ID of 1 - only one settings row exists
  id: serial("id").primaryKey(),
  
  // Page visibility toggles
  hideAbout: boolean("hide_about").default(false).notNull(),
  hideBookings: boolean("hide_bookings").default(false).notNull(),
  
  // Gallery configuration
  useExternalGallery: boolean("use_external_gallery").default(false).notNull(),
  externalGalleryUrl: text("external_gallery_url").default("https://tamasha.myportfolio.com/").notNull(),
  
  // Audit timestamps
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * EVENT_FEEDBACK TABLE
 *
 * Post-event attendee feedback, collected from the unlisted per-event form at
 * /feedback/[slug]. One row per submission; no auth, no account required.
 *
 * IMPORTANT - why eventId is "set null" and not "cascade":
 * cleanupExpiredEvents() in admin-actions.ts HARD-DELETES any event whose
 * startTime is more than 100 days old. A cascading FK would silently take every
 * feedback response with it. Instead the FK nulls out, and eventSlug/eventTitle
 * are snapshotted at submission time so responses stay attributable forever.
 */
export const eventFeedback = pgTable("event_feedback", {
  // Primary identifier
  id: serial("id").primaryKey(),

  // Event linkage - nullable on purpose (see note above)
  eventId: integer("event_id").references(() => events.id, { onDelete: "set null" }),
  eventSlug: varchar("event_slug", { length: 255 }).notNull(), // snapshot, survives purge
  eventTitle: varchar("event_title", { length: 255 }).notNull(), // snapshot, survives purge

  // Overall experience, 1-5. The only required rating.
  overallRating: integer("overall_rating").notNull(),

  // Category ratings, 1-5, all optional so attendees can skip what they have
  // no opinion on rather than guessing.
  musicRating: integer("music_rating"),
  venueRating: integer("venue_rating"),
  soundRating: integer("sound_rating"),
  crowdRating: integer("crowd_rating"),
  vibesRating: integer("vibes_rating"),

  // Net Promoter Score, 0-10, plus a simpler yes/no return intent
  npsScore: integer("nps_score"),
  wouldReturn: boolean("would_return"),

  // Open-ended written feedback
  highlight: text("highlight"), // what they loved
  improvement: text("improvement"), // what could be better

  // Optional identity - asked for at the top of the form, never required
  attendeeName: varchar("attendee_name", { length: 200 }),

  // Optional marketing capture
  email: varchar("email", { length: 320 }), // for future event announcements
  heardFrom: varchar("heard_from", { length: 100 }), // instagram / friend / etc.

  // Submission timestamp
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    eventIdx: index("event_feedback_event_idx").on(table.eventId),
    slugIdx: index("event_feedback_slug_idx").on(table.eventSlug),
    createdAtIdx: index("event_feedback_created_at_idx").on(table.createdAt),
  };
});

// Feedback belongs to (at most) one event
export const eventFeedbackRelations = relations(eventFeedback, ({ one }) => ({
  event: one(events, {
    fields: [eventFeedback.eventId],
    references: [events.id],
  }),
}));


/**
 * POSTER_LINKS TABLE
 *
 * Short branded QR targets for printed posters: nazaara.live/p/<code>.
 *
 * The destination lives here rather than in code so a printed poster can be
 * repointed after it is on the wall - set destination_override to send scans
 * straight to the ticket vendor, or flip is_active to retire a batch.
 *
 * event_slug is a plain string, not a foreign key, on purpose: events older
 * than 100 days are hard-deleted by cleanupExpiredEvents() and a poster link
 * must not vanish with them.
 */
export const posterLinks = pgTable("poster_links", {
  id: serial("id").primaryKey(),

  code: varchar("code", { length: 64 }).notNull().unique(), // e.g. "kt-street"
  label: varchar("label", { length: 255 }).notNull(), // shown in admin
  eventSlug: varchar("event_slug", { length: 255 }).notNull(),

  city: varchar("city", { length: 100 }),
  placement: varchar("placement", { length: 100 }), // street | campus | venue
  campaign: varchar("campaign", { length: 100 }).default("king-tour-2026").notNull(),

  // NULL = land on the event page. Set to override without reprinting.
  destinationOverride: text("destination_override"),

  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    codeIdx: index("poster_links_code_idx").on(table.code),
  };
});

/**
 * POSTER_SCANS TABLE
 *
 * One row per human scan. Bots and link-preview fetchers are filtered out
 * before insert (see isLikelyBot in lib/poster-links.ts) so counts stay real.
 * Only coarse geo from Vercel edge headers is kept - no IP addresses.
 */
export const posterScans = pgTable("poster_scans", {
  id: serial("id").primaryKey(),

  linkId: integer("link_id").references(() => posterLinks.id, { onDelete: "cascade" }).notNull(),
  scannedAt: timestamp("scanned_at").defaultNow().notNull(),

  country: varchar("country", { length: 10 }),
  region: varchar("region", { length: 100 }),
  city: varchar("city", { length: 100 }),

  referrer: text("referrer"),
  userAgent: text("user_agent"),
}, (table) => {
  return {
    linkIdx: index("poster_scans_link_idx").on(table.linkId),
    timeIdx: index("poster_scans_time_idx").on(table.scannedAt),
  };
});

// Each scan belongs to one poster link
export const posterScansRelations = relations(posterScans, ({ one }) => ({
  link: one(posterLinks, {
    fields: [posterScans.linkId],
    references: [posterLinks.id],
  }),
}));

export const posterLinksRelations = relations(posterLinks, ({ many }) => ({
  scans: many(posterScans),
}));
