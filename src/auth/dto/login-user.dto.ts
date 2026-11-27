import {
  IsByteLength,
  IsEmail,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';

export class LoginAuthDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(1, 72)
  @IsByteLength(0, 72)
  password!: string;
}
