import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Length,
  Matches,
  MaxLength,
  IsByteLength,
} from 'class-validator';

export class RegisterUserDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(8, 72)
  @IsByteLength(0, 72)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[\s\S]+$/, {
    message:
      'The password must contain an uppercase letter, a lowercase letter and a number',
  })
  password!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 100)
  name!: string;
}
