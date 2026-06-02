import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider border transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-primary/10 text-primary border-primary/30',
        US: 'bg-blue-900/40 text-blue-300 border-blue-700/50',
        bull: 'bg-bull/15 text-bull border-bull/30 font-mono',
        bear: 'bg-bear/15 text-bear border-bear/30 font-mono',
        neutral: 'bg-surface-3 text-muted-foreground border-border',
        open: 'bg-bull/15 text-bull border-bull/30',
        closed: 'bg-surface-2 text-muted-foreground border-border',
      },
    },
    defaultVariants: { variant: 'default' },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
