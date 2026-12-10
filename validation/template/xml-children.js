/** The direct children of `element` with the given local name. */
export function childrenOf(element, localName) {
    return Array.from(element.children).filter(child => child.localName === localName);
}
/** The direct child with the given local name and `name` attribute. */
export function childNamed(element, localName, name) {
    return childrenOf(element, localName).find(child => child.getAttribute('name') === name);
}
//# sourceMappingURL=xml-children.js.map