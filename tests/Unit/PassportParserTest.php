<?php

namespace Tests\Unit;

use Addons\DocumentIntelligence\Services\Parsers\PassportParser;
use Addons\DocumentIntelligence\Support\IcaoCountries;
use PHPUnit\Framework\TestCase;

/** Reading a passport photo page: the MRZ, its check digits, and the printed page as a cross-check. */
class PassportParserTest extends TestCase
{
    public function test_a_well_formed_mrz_is_read_with_nothing_to_check(): void
    {
        // The ICAO 9303 specimen.
        $parsed = (new PassportParser)->parse("P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10");

        $this->assertSame(['ANNA MARIA', 'ERIKSSON', 'L898902C3', 'UTO', '1974-08-12', 'female', '2012-04-15'], [
            $parsed['first_name'], $parsed['last_name'], $parsed['passport_number'], $parsed['nationality'],
            $parsed['date_of_birth'], $parsed['gender'], $parsed['expiry_date'],
        ]);
        $this->assertSame([], $parsed['unsure']);
    }

    public function test_an_issuing_country_other_than_the_nationality_and_short_codes_are_read_right(): void
    {
        // British Overseas Territories: issued by GBR, nationality GBD.
        $british = (new PassportParser)->parse("P<GBRSMITH<<JOHN<<<<<<<<<<<<<<<<<<<<<<<<<<<<<\nL898902C36GBD7408122F1204159ZE184226B<<<<<10");
        $this->assertSame(['JOHN', 'SMITH', 'GBD'], [$british['first_name'], $british['last_name'], $british['nationality']]);

        // Germany's one-letter code, as on its specimen passport.
        $german = (new PassportParser)->parse("P<D<<MUSTERMANN<<ERIKA<<<<<<<<<<<<<<<<<<<<<<\nC01X00T478D<<6408125F2702283<<<<<<<<<<<<<<<4");
        $this->assertSame(['ERIKA', 'MUSTERMANN', 'D', '1964-08-12', '2027-02-28'], [$german['first_name'], $german['last_name'], $german['nationality'], $german['date_of_birth'], $german['expiry_date']]);
        $this->assertSame([], $german['unsure']);

        $this->assertSame(['Germany', 'France', 'Refugee'], [IcaoCountries::name('D<<'), IcaoCountries::name('fra'), IcaoCountries::name('XXB')]);
        $this->assertNull(IcaoCountries::name('DEL'));
    }

    public function test_a_line_without_the_issuing_country_and_filler_read_as_letters_and_digits(): void
    {
        $text = implode("\n", [
            'UNITED STATES OF AMERICA', 'Surname / Nom / Apellidos', 'DE LA PAZ', 'Given Names / Prénoms / Nombres', 'MICHELLE',
            'Date of birth / Date de naissance', '07 Aug 1999', 'Date of issue', '06 Feb 2008', 'Date of expiration', '05 Feb 2018',
            'P< DELAPAZ <<MICHELLEK<K66<6666666644<<<<<<<<',
            '910239248 2USA6401171F1812051900781200<129676',
        ]);
        $parsed = (new PassportParser)->parse($text);

        // Names come out clean, the printed spelling (with its spaces) preferred.
        $this->assertSame(['MICHELLE', 'DE LA PAZ', '910239248', 'USA'], [$parsed['first_name'], $parsed['last_name'], $parsed['passport_number'], $parsed['nationality']]);
        // The MRZ dates disagree with the printed ones on this (edited) image: both need a look.
        $this->assertSame(['1964-01-17', '2018-12-05'], [$parsed['date_of_birth'], $parsed['expiry_date']]);
        $this->assertContains('date_of_birth', $parsed['unsure']);
        $this->assertContains('expiry_date', $parsed['unsure']);
    }

    public function test_a_missing_check_digit_does_not_shift_the_other_fields(): void
    {
        $text = implode("\n", [
            'Surname', 'HASAN', 'Given Name', 'MD. TAWHID', 'Date of Birth', '01 JAN 1990', 'Date of Expiry', '09 MAR 2030',
            'P<BGDHASAN<<MD<TAWHID <<<<<<<<<<<K<<<<<<<<<<',
            'A12345678BGD9001017M3003092<<<<<<<<<<<<<02',
        ]);
        $parsed = (new PassportParser)->parse($text);

        $this->assertSame(['MD TAWHID', 'HASAN', 'A12345678', 'BGD', '1990-01-01', 'male', '2030-03-09'], [
            $parsed['first_name'], $parsed['last_name'], $parsed['passport_number'], $parsed['nationality'],
            $parsed['date_of_birth'], $parsed['gender'], $parsed['expiry_date'],
        ]);
        // This sample's check digits are wrong, so its dates still get a "check" mark.
        $this->assertContains('date_of_birth', $parsed['unsure']);
    }
}
