import { Column, CreateDateColumn, Entity, ForeignKey, Index, PrimaryGeneratedColumn } from "typeorm";

@Entity('bid')
export class Bid {

    @PrimaryGeneratedColumn('uuid')
    id!: number

    @Column('decimal')
    bid!: number

    @Column('uuid')
    @Index()
    @ForeignKey('users')
    userId!: string

    @Column('uuid')
    @Index()
    @ForeignKey('posts')
    postId!: string

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;
}
