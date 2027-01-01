// Lets a picture be imported. Next.js writes the same line into next-env.d.ts, which is git-ignored and so
// isn't there when CI checks the types
/// <reference types="next/image-types/global" />

declare module '*.css'