import { useTilt } from './use3d';

/* 3D 倾斜卡片：把手写的 useTilt 包装成组件，方便在列表里使用。
   注意不在内部包额外元素（<button> 内只能放行内/块级内容且会破坏 flex 布局），
   层次抬升交给 CSS：给需要浮起的子元素加 .tilt-lift 类即可。 */
export default function TiltCard({
  as: Tag = 'div',
  max = 7,
  className = '',
  children,
  ...rest
}) {
  const ref = useTilt({ max });
  return (
    <Tag ref={ref} className={`tilt-3d ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
