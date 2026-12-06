import {
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum AuctionStatus {
  Open = 'open',
  Closed = 'closed',
}

@Entity('posts')
export class Post {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('text')
  name!: string;

  @Column('text')
  description!: string;

  // Preserve the existing database column; PostgreSQL numeric values are strings.
  @Column('decimal', { name: 'price' })
  startingPrice!: string;

  @Column({ type: 'enum', enum: AuctionStatus, default: AuctionStatus.Open })
  status!: AuctionStatus;

  @Column('text', { nullable: true })
  image!: string | null;

  @Column('uuid')
  @Index()
  @ForeignKey('users')
  userId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
