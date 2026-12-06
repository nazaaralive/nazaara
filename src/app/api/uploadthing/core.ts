import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

const f = createUploadthing();

// Every upload route is admin-only: the middleware below rejects anyone who is
// not signed in with the admin role, before any file is accepted.

// FileRouter for your app, can contain multiple FileRoutes
export const ourFileRouter = {
  // Event poster upload route
  eventPoster: f({
    image: {
      maxFileSize: "16MB",
      maxFileCount: 1,
    },
  })
    .middleware(async ({ req }) => {
      // Authenticate the user using your existing auth system
      const session = await auth.api.getSession({
        headers: await headers()
      });

      // If you throw, the user will not be able to upload
      if (!session || session.user.role !== "admin") throw new UploadThingError("Unauthorized");

      // Whatever is returned here is accessible in onUploadComplete as `metadata`
      return { userId: session.user.id, userEmail: session.user.email };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      // This code RUNS ON YOUR SERVER after upload
      console.log("Upload complete for userId:", metadata.userId);
      console.log("File URL:", file.appUrl);
      console.log("File Key:", file.key);

      // Return data that will be available on the client
      return { 
        uploadedBy: metadata.userId,
        url: file.appUrl,
        key: file.key,
        name: file.name,
        size: file.size
      };
    }),

  // Venue image upload route (for future use)
  venueImage: f({
    image: {
      maxFileSize: "16MB",
      maxFileCount: 1,
    },
  })
    .middleware(async ({ req }) => {
      const session = await auth.api.getSession({
        headers: await headers()
      });

      if (!session || session.user.role !== "admin") throw new UploadThingError("Unauthorized");

      return { userId: session.user.id, userEmail: session.user.email };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      console.log("Venue image upload complete for userId:", metadata.userId);
      console.log("File URL:", file.appUrl);
      console.log("File Key:", file.key);

      return { 
        uploadedBy: metadata.userId,
        url: file.appUrl,
        key: file.key,
        name: file.name,
        size: file.size
      };
    }),

  // Artist image upload route (for future use)
  artistImage: f({
    image: {
      maxFileSize: "16MB",
      maxFileCount: 1,
    },
  })
    .middleware(async ({ req }) => {
      const session = await auth.api.getSession({
        headers: await headers()
      });

      if (!session || session.user.role !== "admin") throw new UploadThingError("Unauthorized");

      return { userId: session.user.id, userEmail: session.user.email };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      console.log("Artist image upload complete for userId:", metadata.userId);
      console.log("File URL:", file.appUrl);
      console.log("File Key:", file.key);

      return { 
        uploadedBy: metadata.userId,
        url: file.appUrl,
        key: file.key,
        name: file.name,
        size: file.size
      };
    }),

  // Gallery image upload route
  galleryImage: f({
    image: {
      maxFileSize: "1GB",
      maxFileCount: 1000, // Allow batch uploading up to 100 images at once
    },
  })
    .middleware(async ({ req }) => {
      const session = await auth.api.getSession({
        headers: await headers()
      });

      // Gallery photos may also be uploaded by photographers (role "editor").
      const role = session?.user.role;
      if (!session || (role !== "admin" && role !== "editor")) throw new UploadThingError("Unauthorized");

      return { userId: session.user.id, userEmail: session.user.email };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      console.log("Gallery image upload complete for userId:", metadata.userId);
      console.log("File URL:", file.appUrl);
      console.log("File Key:", file.key);

      return { 
        uploadedBy: metadata.userId,
        url: file.appUrl,
        key: file.key,
        name: file.name,
        size: file.size
      };
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
