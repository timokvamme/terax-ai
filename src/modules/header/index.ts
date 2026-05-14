// Header strip dissolved per Feature B — each leaf's `LeafTabBar` lives at
// the window's top edge and carries the chrome that used to be in `Header`.
// `SearchInline` remains as a floating overlay scoped to the focused leaf.
export {
  SearchInline,
  type SearchInlineHandle,
  type SearchTarget,
} from "./SearchInline";
