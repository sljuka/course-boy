// Every word the phone app shows, in one place. Temporary: these become
// i18next keys in the desktop's locale files (src/locales/), shared by both
// apps, when the phone app gets translations. Screens take their text from
// here, never as literals.
export const copy = {
  tabs: { learn: "Learn", programs: "Programs", channels: "Channels" },
  learn: {
    importAction: "Import a course or program",
    importLabel: "Import",
    myCourses: "My courses",
    emptyTitle: "No courses yet",
    emptyDescription: "Ask your teacher for a course's code, or scan their QR code, and import it here.",
    importButton: "Import a course",
    uiKit: "UI kit",
  },
  programs: {
    emptyTitle: "No programs yet",
    emptyDescription: "A program is a set of courses to take in order, from one teacher.",
    importButton: "Import a program",
  },
  channels: {
    emptyTitle: "No channels yet",
    emptyDescription: "A channel is a teacher's page with their courses and programs. You'll find it on their courses.",
  },
  import: {
    title: "Import",
    subtitle: "A course, program or channel",
    close: "Close",
    scanCaption: "Point the camera at your teacher's QR code",
    cameraAsk: "Matko needs the camera to scan a QR code.",
    cameraAllow: "Allow the camera",
    cameraOff: "The camera is off for Matko. Turn it on in Settings, or paste the code below.",
    openSettings: "Open Settings",
    notMatko: "That QR code isn't a Matko course.",
    found: "Found a course code",
    scanAgain: "Scan again",
    codeLabel: "Or paste a course code",
    codePlaceholder: "Paste a code or matko:// link",
    codeInvalid: "This isn't a Matko course code.",
    importButton: "Import",
    starting: "Finding the course among others who have it and downloading it…",
    failed: (message: string) => `Import failed: ${message}`,
  },
  course: {
    back: "Back",
    notFound: "This course isn't on this phone.",
    lessons: (count: number) => (count === 1 ? "1 lesson" : `${count} lessons`),
    start: (lesson: string) => `Start: ${lesson}`,
  },
  lesson: {
    close: "Close lesson",
    position: (current: number, total: number) => `${current} of ${total}`,
    previous: "Previous",
    next: "Next",
    finish: "Back to the course",
    notFound: "This lesson isn't in the course.",
  },
  uiKit: { title: "UI kit", back: "Back" },
} as const;
