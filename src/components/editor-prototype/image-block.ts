import {
  createBlockSpec,
  createImageBlockConfig,
  imageParse,
  imageRender,
  imageToExternalHTML,
} from "@blocknote/core";

// BlockNote's own picture block with one more setting (SLJ-257): `side`,
// where it sits. "full" (the default) is full width; "left" and "right" put
// it beside the text, which flows around it in lessons (typeset.css). Made
// from BlockNote's own parts, so it renders, resizes and parses as before.
const imageConfig = createImageBlockConfig({});

export const imageBlockSpec = createBlockSpec(
  {
    ...imageConfig,
    propSchema: {
      ...imageConfig.propSchema,
      side: { default: "full" as const, values: ["full", "left", "right"] as const },
    },
  },
  {
    meta: { fileBlockAccept: ["image/*"] },
    parse: imageParse({}),
    // Typed for BlockNote's picture block exactly; they only read its own
    // props, so the added `side` changes nothing for them.
    render: imageRender({}) as unknown as never,
    runsBefore: ["file"],
    toExternalHTML: imageToExternalHTML({}) as unknown as never,
  },
);
