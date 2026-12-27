export const getImageRequestOptions = (rawPrompt: string, fallbackAspectRatio?: string) => {
  const ratioDirective = /(?:--ar\s*|aspect\s*ratio\s*)(1:1|16:9|9:16|4:3|3:4|3:2|2:3|4:5|5:4)/i;
  const match = rawPrompt.match(ratioDirective);
  const resolutionDirective = /--resolution\s*=?\s*(512|768|1k|1\.5k|2k|4k)\b/i;
  const resolutionMatch = rawPrompt.match(resolutionDirective);
  const prompt = rawPrompt
    .replace(ratioDirective, '')
    .replace(resolutionDirective, '')
    .trim()
    .replace(/\bporche\b/gi, 'Porsche')
    .replace(/\bbloosme\b/gi, 'blossom')
    .replace(/\bblossome\b/gi, 'blossom')
    .replace(/\benviorn(?:wmnt|ment)\b/gi, 'environment');
  const aspectRatio = match?.[1]
    ? match[1]
    : /\b(portrait|vertical|phone wallpaper)\b/i.test(prompt)
      ? '9:16'
      : /\b(landscape|wide|banner|wallpaper)\b/i.test(prompt)
        ? '16:9'
        : fallbackAspectRatio || '1:1';
  return {
    prompt: prompt || rawPrompt.trim(),
    aspectRatio,
    resolution: resolutionMatch?.[1].toUpperCase() || '1K',
  };
};
