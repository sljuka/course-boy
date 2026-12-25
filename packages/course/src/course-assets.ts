function znamoAssetUrl(courseId: string, filename: string): string {
  return `znamo-asset://${courseId}/${encodeURIComponent(filename)}`;
}

export { znamoAssetUrl };
