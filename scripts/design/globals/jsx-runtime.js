// The JSX runtime, over the page's own React.
const { React } = window;
export const { Fragment } = React;
export const jsx = (type, props, key) => React.createElement(type, key === undefined ? props : { ...props, key });
export const jsxs = (type, props, key) => {
  const { children, ...rest } = props;
  return React.createElement(type, key === undefined ? rest : { ...rest, key }, ...children);
};
