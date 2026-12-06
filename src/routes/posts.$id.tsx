import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmployeeLayout, EmptyState } from '@/components/thrive/shared';
import { LearningCard, Community } from '@/components/thrive/learning';
import { useThrive } from '@/components/thrive/provider';
import { pageHead } from '@/services/metadata';
export const Route = createFileRoute('/posts/$id')({ head: () => pageHead('Learning Conversation', 'Explore a THRIVE learning post and share sentences with your fellow Conquerors.'), component: CommentsPage });
function CommentsPage() {
  const { id } = Route.useParams(); const { posts } = useThrive();
  const post = posts.find(p => p.id === id && p.status === 'Published');
  return <EmployeeLayout><div className="conversation-page"><Button variant="ghost" asChild className="mb-4 px-0"><Link to="/" search={{ post: id }}><ArrowLeft />Back to discoveries</Link></Button>{post ? <><LearningCard post={post} compact /><Community key={post.id} post={post} /></> : <EmptyState title="This discovery is not available" description="Return to the main page for published words and phrases." />}</div></EmployeeLayout>;
}
