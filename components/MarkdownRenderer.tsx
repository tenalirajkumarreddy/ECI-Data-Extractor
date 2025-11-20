import React from 'react';
import { marked } from 'marked';

interface MarkdownRendererProps {
  content: string;
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  // Parse the markdown content into HTML
  const htmlContent = marked.parse(content, { async: false }) as string;

  return (
    <div className="prose prose-indigo prose-sm md:prose-base max-w-none font-sans leading-relaxed overflow-x-hidden">
       <div dangerouslySetInnerHTML={{ __html: htmlContent }} />
    </div>
  );
};

export default MarkdownRenderer;