// Census 2023 urban localities (PBS Table 2); district and tehsil names adapted from PakDataKit.
export const pakistanLocations: Record<string, Record<string, {tehsils: string[];cities: string[]}>> = {
  "Punjab": {
    "Attock": {
      "tehsils": [
        "Attock",
        "Fateh Jang",
        "Hasan Abdal",
        "Hazro",
        "Jand",
        "Pindi Gheb"
      ],
      "cities": [
        "Attock",
        "Fateh Jang",
        "Ghur Ghushti",
        "Hasan Abdal",
        "Hazro",
        "Jand",
        "Kamra",
        "Mirza",
        "Pindi Gheb",
        "Sanjwal"
      ]
    },
    "Bahawalnagar": {
      "tehsils": [
        "Bahawalnagar",
        "Chishtian",
        "Fort Abbas",
        "Haroonabad",
        "Minchinabad"
      ],
      "cities": []
    },
    "Bahawalpur": {
      "tehsils": [
        "Ahmadpur East",
        "Bahawalpur City",
        "Bahawalpur Saddar",
        "Hasilpur",
        "Khairpur Tamewali",
        "Yazman"
      ],
      "cities": [
        "Ahmadpur East",
        "Bahawalpur",
        "Chani Goth",
        "Hasilpur",
        "Khairpur Tamewali",
        "Khanqah Sharif",
        "Mubarak Pur",
        "Qaim Pur",
        "Samasatta",
        "Uch Sharif",
        "Yazman"
      ]
    },
    "Bhakkar": {
      "tehsils": [
        "Bhakkar",
        "Darya Khan",
        "Kalur Kot",
        "Mankera"
      ],
      "cities": [
        "Bhakkar",
        "Darya Khan",
        "Dullewala",
        "Hyderabad",
        "Jandanwala",
        "Kalur Kot",
        "Kotla Jam Dagger",
        "Mankera"
      ]
    },
    "Chakwal": {
      "tehsils": [
        "Chakwal",
        "Choa Saidan Shah",
        "Kallar Kahar",
        "Lawa",
        "Tala Gang"
      ],
      "cities": [
        "Bhaun",
        "Chakwal",
        "Choa Saidan Shah",
        "Dhudial",
        "Kallar Kahar",
        "Lawa",
        "Talagang"
      ]
    },
    "Chiniot": {
      "tehsils": [
        "Bhawana",
        "Chiniot",
        "Lalian"
      ],
      "cities": [
        "Bhawana",
        "Chenab Nagar",
        "Chiniot",
        "Lalian"
      ]
    },
    "Dera Ghazi Khan": {
      "tehsils": [
        "Dera Ghazi Khan",
        "Koh-e-Suleman",
        "Kot Chhutta",
        "Taunsa"
      ],
      "cities": []
    },
    "Faisalabad": {
      "tehsils": [
        "Chak Jhumra",
        "Faisalabad City",
        "Faisalabad Sadar",
        "Jaranwala",
        "Sammundri",
        "Tandlian Wala"
      ],
      "cities": [
        "Chak Jhumra",
        "Dijkot",
        "Faisalabad",
        "Jaranwala",
        "Khurian Wala",
        "Mamu Kanjan",
        "Sammundari",
        "Tandlian Wala"
      ]
    },
    "Gujranwala": {
      "tehsils": [
        "Gujranwala City",
        "Gujranwala Saddar",
        "Kamoke",
        "Nowshera Virkan",
        "Wazirabad"
      ],
      "cities": [
        "Ali Pur Chatha",
        "Dhonkal",
        "Eminabad",
        "Ghakkhar",
        "Gujranwala",
        "Kamoke",
        "Ludhewala Waraich",
        "Nowshera Virkan",
        "Qila Didar Singh",
        "Rasool Nagar",
        "Sohdhra",
        "Wazirabad"
      ]
    },
    "Gujrat": {
      "tehsils": [
        "Gujrat",
        "Kharian",
        "Sarai Alamgir"
      ],
      "cities": [
        "Dinga",
        "Gujrat",
        "Jalalpur Jattan",
        "Kharian",
        "Kunjah",
        "Lala Musa",
        "Mangowal",
        "Sarai Alamgir",
        "Shadiwal"
      ]
    },
    "Hafizabad": {
      "tehsils": [
        "Hafizabad",
        "Pindi Bhattian"
      ],
      "cities": [
        "Hafizabad",
        "Jalalpur Bhattian",
        "Pindi Bhattian",
        "Sukheke",
        "Vanike Tarar"
      ]
    },
    "Jhang": {
      "tehsils": [
        "18-Hazari",
        "Ahmadpur Sial",
        "Jhang",
        "Shorkot"
      ],
      "cities": [
        "18-Hazari",
        "Ahmadpur Sial",
        "Bagh",
        "Garh Maharaja",
        "Jhang",
        "Shorkot"
      ]
    },
    "Jhelum": {
      "tehsils": [
        "Dina",
        "Jhelum",
        "Pind Dadan Khan",
        "Sohawa"
      ],
      "cities": [
        "Dina",
        "Domeli",
        "Jhelum",
        "Khewra",
        "Mangla",
        "Pind Dadan Khan",
        "Sohawa"
      ]
    },
    "Kasur": {
      "tehsils": [
        "Chunian",
        "Kasur",
        "Kot Radha Kishan",
        "Pattoki"
      ],
      "cities": [
        "Alahabad",
        "Chunian",
        "Kanganpur",
        "Kasur",
        "Khadian",
        "Kot Radha Kishan",
        "Mustafabad",
        "Pattoki",
        "Phool Nagar",
        "Raja Jang"
      ]
    },
    "Khanewal": {
      "tehsils": [
        "Jahanian",
        "Kabirwala",
        "Khanewal",
        "Mian Channu"
      ],
      "cities": [
        "Abdul Hakim",
        "Jahanian",
        "Kabirwala",
        "Khanewal",
        "Makhdoompur Pahoran",
        "Mian Channu",
        "Sarai Sidhu",
        "Tulamba"
      ]
    },
    "Khushab": {
      "tehsils": [
        "Khushab",
        "Noor Pur",
        "Nowshera",
        "Quaidabad"
      ],
      "cities": [
        "Girote",
        "Hadali",
        "Jauharabad",
        "Khushab",
        "Mitha Tawana",
        "Noor Pur",
        "Nowshera",
        "Quaidabad"
      ]
    },
    "Kot Addu": {
      "tehsils": [
        "Chowk Sarwar Shaheed",
        "Kot Addu"
      ],
      "cities": []
    },
    "Lahore": {
      "tehsils": [
        "Lahore Cantt",
        "Lahore City",
        "Model Town",
        "Raiwind",
        "Shalimar"
      ],
      "cities": [
        "Lahore",
        "Walton"
      ]
    },
    "Layyah": {
      "tehsils": [
        "Choubara",
        "Karor Lal Esan",
        "Layyah"
      ],
      "cities": [
        "Chaubara",
        "Chowk Azam",
        "Fateh Pur",
        "Karor Lal Esan",
        "Layyah"
      ]
    },
    "Lodhran": {
      "tehsils": [
        "Dunyapur",
        "Kahror Pacca",
        "Lodhran"
      ],
      "cities": [
        "Dhanote",
        "Dunyapur",
        "Kahror Pacca",
        "Lodhran"
      ]
    },
    "Mandi Bahauddin": {
      "tehsils": [
        "Malakwal",
        "Mandi Bahauddin",
        "Phalia"
      ],
      "cities": []
    },
    "Mianwali": {
      "tehsils": [
        "Isakhel",
        "Mianwali",
        "Piplan"
      ],
      "cities": [
        "Daud Khel",
        "Harnoli",
        "Isa Khel",
        "Kalabagh",
        "Kamar Mashani",
        "Kundian",
        "Liaqatabad",
        "Mianwali"
      ]
    },
    "Multan": {
      "tehsils": [
        "Jalalpur Pirwala",
        "Multan City",
        "Multan Saddar",
        "Shujabad"
      ],
      "cities": [
        "Jalalpur Pirwala",
        "Makhdoom Rashid",
        "Multan",
        "Qadirpur Ran",
        "Shujabad"
      ]
    },
    "Murree": {
      "tehsils": [
        "Kotli Sattian",
        "Murree"
      ],
      "cities": []
    },
    "Muzaffargarh": {
      "tehsils": [
        "Alipur",
        "Chowk Sarwar Shaheed",
        "Jatoi",
        "Kot Addu",
        "Muzaffargarh"
      ],
      "cities": []
    },
    "Nankana Sahib": {
      "tehsils": [
        "Nankana Sahib",
        "Sangla Hill",
        "Shah Kot"
      ],
      "cities": []
    },
    "Narowal": {
      "tehsils": [
        "Narowal",
        "Shakargarh",
        "Zafarwal"
      ],
      "cities": [
        "Badhomalhi",
        "Narowal",
        "Qila Sobha Singh",
        "Shakargarh",
        "Zafarwal"
      ]
    },
    "Okara": {
      "tehsils": [
        "Depalpur",
        "Okara",
        "Renala Khurd"
      ],
      "cities": [
        "Bangla Gogera",
        "Basirpur",
        "Depalpur",
        "Haveli Lakha Wasawewala",
        "Hujra Shah Muqeem",
        "Mandi Ahmad Abad",
        "Okara",
        "Renala Khurd"
      ]
    },
    "Pakpattan": {
      "tehsils": [
        "Arif Wala",
        "Pakpattan"
      ],
      "cities": [
        "Arif Wala",
        "Malka Hans",
        "Pakpattan",
        "Qabula"
      ]
    },
    "Rahim Yar Khan": {
      "tehsils": [
        "Khanpur",
        "Liaquat Pur",
        "Rahim Yar Khan",
        "Sadiqabad"
      ],
      "cities": []
    },
    "Rajanpur": {
      "tehsils": [
        "De-Excluded Area Rajanpur",
        "Jampur",
        "Rajanpur",
        "Rojhan"
      ],
      "cities": [
        "Dajal",
        "Fazalpur",
        "Haji Pur",
        "Jampur",
        "Kot Mithan",
        "Kotla Mughlan",
        "Mohammad Pur",
        "Rajanpur",
        "Rojhan"
      ]
    },
    "Rawalpindi": {
      "tehsils": [
        "Gujar Khan",
        "Kahuta",
        "Kallar Sayaddan",
        "Kotli Sattian",
        "Murree",
        "Rawalpindi",
        "Taxila"
      ],
      "cities": [
        "Chaklala",
        "Daultala",
        "Gujar Khan",
        "Kahuta",
        "Kallar Syedan",
        "Kotli Sattian",
        "Murree",
        "Murree Hills",
        "Rawalpindi",
        "Taxila",
        "Wah"
      ]
    },
    "Sahiwal": {
      "tehsils": [
        "Chichawatni",
        "Sahiwal"
      ],
      "cities": [
        "Chichawatni",
        "Harappa",
        "Kameer",
        "Sahiwal"
      ]
    },
    "Sargodha": {
      "tehsils": [
        "Bhalwal",
        "Bhera",
        "Kot Momin",
        "Sahiwal",
        "Sargodha",
        "Shahpur",
        "Sillanwali"
      ],
      "cities": [
        "46-Adda",
        "Bhagtan Wala",
        "Bhalwal",
        "Bhera",
        "Dharema",
        "Farooka",
        "Jhawarian",
        "Kot Momin",
        "Miani",
        "Phularwan",
        "Sahiwal",
        "Sargodha",
        "Shahpur City",
        "Shahpur Saddar",
        "Sillanwali"
      ]
    },
    "Sheikhupura": {
      "tehsils": [
        "Ferozewala",
        "Muridke",
        "Safdarabad",
        "Sharak Pur",
        "Sheikhupura"
      ],
      "cities": [
        "Farooq Abad",
        "Ferozewala",
        "Khanqah Dogran",
        "Kot Abdul Malik",
        "Manawala Jodh Singh",
        "Muridke",
        "Narang Mandi",
        "Safdarabad",
        "Sharak Pur",
        "Sheikhupura"
      ]
    },
    "Sialkot": {
      "tehsils": [
        "Daska",
        "Pasrur",
        "Sambrial",
        "Sialkot"
      ],
      "cities": [
        "Bhopalwala",
        "Chawinda",
        "Daska",
        "Jamke Cheema",
        "Kotli Loharan",
        "Pasrur",
        "Sambrial",
        "Sialkot"
      ]
    },
    "Talagang": {
      "tehsils": [
        "Lawa",
        "Tala Gang"
      ],
      "cities": []
    },
    "Taunsa": {
      "tehsils": [
        "Koh-e-Suleman",
        "Taunsa"
      ],
      "cities": []
    },
    "Toba Tek Singh": {
      "tehsils": [
        "Gojra",
        "Kamalia",
        "Pirmahal",
        "Toba Tek Singh"
      ],
      "cities": []
    },
    "Vehari": {
      "tehsils": [
        "Burewala",
        "Mailsi",
        "Vehari"
      ],
      "cities": [
        "Burewala",
        "Jalla Jeem",
        "Karampur",
        "Mailsi",
        "Tibba Sultanpur",
        "Vehari"
      ]
    },
    "Wazirabad": {
      "tehsils": [
        "Wazirabad"
      ],
      "cities": []
    }
  },
  "Sindh": {
    "Badin": {
      "tehsils": [
        "Badin",
        "Golarchi (S.F. Rahu)",
        "Matli",
        "Talhar",
        "Tando Bago"
      ],
      "cities": [
        "Badin",
        "Kadhan",
        "Kario Ghanwar",
        "Khoski",
        "Matli",
        "Nindo",
        "Pangrio",
        "Rajo Khanani",
        "Shaheed Fazal Rahu",
        "Talhar",
        "Tando Bago",
        "Tando Ghulam Ali"
      ]
    },
    "Dadu": {
      "tehsils": [
        "Dadu",
        "Johi",
        "Khairpur Nathan Shah",
        "Mehar"
      ],
      "cities": [
        "Dadu",
        "Johi",
        "Khair Pur Nathan Shah",
        "Mehar",
        "Phulji",
        "Radhan",
        "Sita Road",
        "Thari Mohabat"
      ]
    },
    "Ghotki": {
      "tehsils": [
        "Daharki",
        "Ghotki",
        "Khangarh",
        "Mirpur Mathelo",
        "Ubauro"
      ],
      "cities": [
        "Adilpur",
        "Daharki",
        "Ghotki",
        "Khangarh",
        "Mirpur Mathelo",
        "Ubauro"
      ]
    },
    "Hyderabad": {
      "tehsils": [
        "Hyderabad",
        "Hyderabad City",
        "Latifabad",
        "Qasimabad"
      ],
      "cities": [
        "Husri",
        "Hyderabad",
        "Qasimabad",
        "Tando Jam"
      ]
    },
    "Jacobabad": {
      "tehsils": [
        "Garhi Khairo",
        "Jacobabad",
        "Thul"
      ],
      "cities": [
        "Garhi Khairo",
        "Jacobabad",
        "Mirpur Buriro",
        "Sohrab Khan Sarki",
        "Thul"
      ]
    },
    "Jamshoro": {
      "tehsils": [
        "Kotri",
        "Manjhand",
        "Sehwan",
        "Thano Bula Khan"
      ],
      "cities": [
        "Bhan",
        "Bolhari",
        "Jamshoro",
        "Kotri",
        "Manjhand",
        "Sann",
        "Sehwan",
        "Thano Bula Khan"
      ]
    },
    "Karachi Central": {
      "tehsils": [
        "Gulberg",
        "Liaquatabad",
        "Nazimabad",
        "New Karachi",
        "North Nazimabad"
      ],
      "cities": [
        "Karachi"
      ]
    },
    "Karachi East": {
      "tehsils": [
        "Ferozabad",
        "Gulshan-e-Iqbal",
        "Gulzar-e-Hijri",
        "Jamshed Quarters"
      ],
      "cities": [
        "Faisal",
        "Karachi",
        "Malir"
      ]
    },
    "Karachi South": {
      "tehsils": [
        "Aram Bagh",
        "Civil Lines",
        "Garden",
        "Lyari",
        "Saddar"
      ],
      "cities": [
        "Karachi"
      ]
    },
    "Karachi West": {
      "tehsils": [
        "Manghopir",
        "Mominabad",
        "Orangi"
      ],
      "cities": [
        "Karachi"
      ]
    },
    "Kashmore": {
      "tehsils": [
        "Kandhkot",
        "Kashmore",
        "Tangwani"
      ],
      "cities": [
        "Buxapur",
        "Ghouspur",
        "Guddu",
        "Kandhkot",
        "Karampur",
        "Kashmore",
        "Tangwani"
      ]
    },
    "Keamari": {
      "tehsils": [
        "Baldia",
        "Keamari",
        "Mauripur",
        "Site"
      ],
      "cities": [
        "Karachi",
        "Manora"
      ]
    },
    "Khairpur": {
      "tehsils": [
        "Faiz Ganj",
        "Gambat",
        "Khairpur",
        "Kingri",
        "Kot Diji",
        "Mirwah",
        "Nara",
        "Sobho Dero"
      ],
      "cities": [
        "Agra",
        "Ahmed Pur",
        "Babarloi",
        "Bozdar Wada",
        "Chowndiko",
        "Faqirabad",
        "Gambat",
        "Hingorja",
        "Karondi",
        "Khairpur",
        "Khuhra",
        "Kingri",
        "Kot Diji",
        "Kumb",
        "Pacca Chang",
        "Piryaloi",
        "Ranipur",
        "Setharja",
        "Sobho Dero",
        "Tando Mir Ali",
        "Thari Mirwah",
        "Therhi Ii",
        "Therhi-I"
      ]
    },
    "Korangi": {
      "tehsils": [
        "Korangi",
        "Landhi",
        "Model Colony",
        "Shah Faisal"
      ],
      "cities": [
        "Clifton",
        "Faisal",
        "Karachi",
        "Korangi Creek"
      ]
    },
    "Larkana": {
      "tehsils": [
        "Bakrani",
        "Dokri",
        "Larkana",
        "Ratodero"
      ],
      "cities": [
        "Arija",
        "Badah",
        "Dokri",
        "Garello",
        "Larkana",
        "Naudero",
        "Ratodero"
      ]
    },
    "Malir": {
      "tehsils": [
        "Airport",
        "Bin Qasim",
        "Gadap",
        "Ibrahim Hydri",
        "Murad Memon",
        "Shah Mureed"
      ],
      "cities": [
        "Faisal",
        "Karachi",
        "Korangi Creek",
        "Malir"
      ]
    },
    "Matiari": {
      "tehsils": [
        "Hala",
        "Matiari",
        "Saeedabad"
      ],
      "cities": [
        "Bhit Shah",
        "Hala",
        "Hala Old",
        "Khyber",
        "Matiari",
        "New Saeedabad",
        "Odero Lal Station"
      ]
    },
    "Mirpur Khas": {
      "tehsils": [
        "Digri",
        "Hussain Bux Mari",
        "Jhudo",
        "Kot Ghulam Muhammad",
        "Mirpur Khas",
        "Shujaabad",
        "Sindhri"
      ],
      "cities": [
        "Digri",
        "Hingorno",
        "Jhudo",
        "Kot Ghulam Muhammad",
        "Mirpur Khas",
        "Mirwah",
        "Naukot",
        "Tando Jan Muhammad"
      ]
    },
    "Naushahro Feroze": {
      "tehsils": [
        "Bhiria",
        "Kandiaro",
        "Mehrabpur",
        "Moro",
        "Naushahro Feroze"
      ],
      "cities": []
    },
    "Qambar Shahdadkot": {
      "tehsils": [
        "Kambar Ali Khan",
        "Miro Khan",
        "Nasirabad",
        "Qubo Saeed Khan",
        "Shahdad Kot",
        "Sujawal Junejo",
        "Warah"
      ],
      "cities": []
    },
    "Sanghar": {
      "tehsils": [
        "Jam Nawaz Ali",
        "Khipro",
        "Sanghar",
        "Shahdadpur",
        "Sinjhoro",
        "Tando Adam"
      ],
      "cities": [
        "Berani",
        "Jam Nawaz Ali",
        "Jatia",
        "Jhol",
        "Kandiari",
        "Khadro",
        "Khipro",
        "Perumal",
        "Sanghar",
        "Sarhari",
        "Shahdadpur",
        "Shahpur Chakar",
        "Sinjhoro",
        "Tando Adam",
        "Tando Mitha Khan"
      ]
    },
    "Shaheed Benazir Abad": {
      "tehsils": [
        "Daur",
        "Kazi Ahmed",
        "Nawabshah",
        "Sakrand"
      ],
      "cities": [
        "Bandhi",
        "Buchery",
        "Daulatpur",
        "Daur",
        "Jam Sahib",
        "Kazi Ahmed",
        "Nawabshah",
        "Sakrand",
        "Shahpur Jahania"
      ]
    },
    "Shikarpur": {
      "tehsils": [
        "Garhi Yasin",
        "Khanpur",
        "Lakhi",
        "Shikarpur"
      ],
      "cities": [
        "Chak",
        "Garhi Yasin",
        "Khanpur",
        "Lakhi",
        "Madeji",
        "Rustam",
        "Shikarpur"
      ]
    },
    "Sujawal": {
      "tehsils": [
        "Jati",
        "Kharo Chan",
        "Mirpur Bathoro",
        "Shah Bunder",
        "Sujawal"
      ],
      "cities": [
        "Chuhar Jamali",
        "Daro",
        "Jati",
        "Mirpur Bathoro",
        "Sujawal"
      ]
    },
    "Sukkur": {
      "tehsils": [
        "New Sukkur",
        "Pano Aqil",
        "Rohri",
        "Salehpat",
        "Sukkur City"
      ],
      "cities": [
        "Bagerji",
        "Kandhra",
        "Pano Aqil",
        "Rohri",
        "Salehpat",
        "Sukkur"
      ]
    },
    "Tando Allahyar": {
      "tehsils": [
        "Chamber",
        "Jhando Mari",
        "Tando Allahyar"
      ],
      "cities": []
    },
    "Tando Muhammad Khan": {
      "tehsils": [
        "Bulri Shah Karim",
        "Tando Ghulam Hyder",
        "Tando Muhammad Khan"
      ],
      "cities": [
        "Bulri Shah Karim",
        "Tando Ghulam Hyder",
        "Tando Muhammad Khan"
      ]
    },
    "Tharparkar": {
      "tehsils": [
        "Chachro",
        "Dahli",
        "Diplo",
        "Islamkot",
        "Kaloi",
        "Mithi",
        "Nagar Parkar"
      ],
      "cities": [
        "Chachro",
        "Chelhar",
        "Diplo",
        "Islamkot",
        "Kheme-Jo-Par",
        "Mithi",
        "Nagar Parkar"
      ]
    },
    "Thatta": {
      "tehsils": [
        "Ghorabari",
        "Keti Bunder",
        "Mirpur Sakro",
        "Thatta"
      ],
      "cities": [
        "Garho",
        "Gharo",
        "Ghorabari",
        "Makli",
        "Mirpur Sakro",
        "Thatta"
      ]
    },
    "Umerkot": {
      "tehsils": [
        "Kunri",
        "Pithoro",
        "Samaro",
        "Umer Kot"
      ],
      "cities": [
        "Chhore Old",
        "Dhoronaro",
        "Kunri",
        "Nabi Sar Road",
        "Pithoro",
        "Samaro",
        "Shadi Pali",
        "Umerkot"
      ]
    }
  },
  "Balochistan": {
    "Awaran": {
      "tehsils": [
        "Awaran",
        "Gishkore",
        "Jhal Jao",
        "Korak Jhao",
        "Mashkai"
      ],
      "cities": [
        "Awaran",
        "Gujar Mashkai"
      ]
    },
    "Barkhan": {
      "tehsils": [
        "Barkhan"
      ],
      "cities": [
        "Barkhan"
      ]
    },
    "Barshore": {
      "tehsils": [],
      "cities": []
    },
    "Chagai": {
      "tehsils": [
        "Chagai",
        "Dalbandin",
        "Nokundi",
        "Taftan",
        "Yak Machh"
      ],
      "cities": [
        "Dalbandin"
      ]
    },
    "Chaman": {
      "tehsils": [
        "Chaman City",
        "Chaman Saddar"
      ],
      "cities": [
        "Chaman"
      ]
    },
    "Duki": {
      "tehsils": [
        "Duki",
        "Luni",
        "Talao",
        "Thal Chutyali"
      ],
      "cities": [
        "Duki"
      ]
    },
    "Gwadar": {
      "tehsils": [
        "Gwadar",
        "Jiwani",
        "Ormara",
        "Pasni",
        "Suntser"
      ],
      "cities": [
        "Gwadar",
        "Jiwani",
        "Ormara",
        "Pasni"
      ]
    },
    "Harnai": {
      "tehsils": [
        "Harnai",
        "Khoast",
        "Shahrig"
      ],
      "cities": [
        "Harnai",
        "Shahrig"
      ]
    },
    "Hub": {
      "tehsils": [],
      "cities": []
    },
    "Jaffarabad": {
      "tehsils": [
        "Gandakha",
        "Jhat Pat",
        "Usta Muhammad"
      ],
      "cities": [
        "Dera Allah Yar",
        "Usta Muhammad"
      ]
    },
    "Jhal Magsi": {
      "tehsils": [
        "Gandawa",
        "Jhal Magsi",
        "Mirpur"
      ],
      "cities": [
        "Gandawa"
      ]
    },
    "Kachhi": {
      "tehsils": [
        "Balanari",
        "Bhag",
        "Dhadar",
        "Khattan",
        "Mach",
        "Sanni"
      ],
      "cities": [
        "Bhag",
        "Dhadar",
        "Mach"
      ]
    },
    "Kalat": {
      "tehsils": [
        "Gazg",
        "Johan",
        "Kalat",
        "Mangochar"
      ],
      "cities": [
        "Kalat"
      ]
    },
    "Kech": {
      "tehsils": [
        "Balnigore",
        "Bulaida",
        "Dasht",
        "Hoshab",
        "Mand",
        "Tump",
        "Turbat",
        "Zamoran"
      ],
      "cities": [
        "Bulaida",
        "Tump",
        "Turbat"
      ]
    },
    "Kharan": {
      "tehsils": [
        "Kharan",
        "Patkain",
        "Sar Kharan",
        "Tohmulk"
      ],
      "cities": [
        "Kharan"
      ]
    },
    "Khuzdar": {
      "tehsils": [
        "Aranji",
        "Gresha",
        "Karakh",
        "Khuzdar",
        "Moola",
        "Nal",
        "Ornach",
        "Saroona",
        "Wadh",
        "Zehri"
      ],
      "cities": [
        "Khuzdar",
        "Nal",
        "Wadh",
        "Zehri"
      ]
    },
    "Killa Abdullah": {
      "tehsils": [
        "Dobandi",
        "Gulistan",
        "Killa Abdullah"
      ],
      "cities": []
    },
    "Killa Saifullah": {
      "tehsils": [
        "Badini",
        "Kan Mehtarzai",
        "Killa Saifullah",
        "Loiband",
        "Muslim Bagh",
        "Shinki"
      ],
      "cities": []
    },
    "Kohlu": {
      "tehsils": [
        "Grisani",
        "Kahan",
        "Kohlu",
        "Mawand",
        "Tamboo"
      ],
      "cities": [
        "Kohlu"
      ]
    },
    "Lasbela": {
      "tehsils": [
        "Bela",
        "Dureji",
        "Gaddani",
        "Hub",
        "Kanraj",
        "Lakhra",
        "Liari",
        "Sonmiani/Winder",
        "Uthal"
      ],
      "cities": [
        "Bela",
        "Dureji",
        "Gaddani",
        "Hub",
        "Uthal",
        "Winder"
      ]
    },
    "Loralai": {
      "tehsils": [
        "Bori",
        "Mekhtar"
      ],
      "cities": [
        "Loralai"
      ]
    },
    "Mastung": {
      "tehsils": [
        "Dasht",
        "Khad Kocha",
        "Kirdgap",
        "Mastung"
      ],
      "cities": [
        "Mastung"
      ]
    },
    "Musakhel": {
      "tehsils": [
        "Drug",
        "Kingri",
        "Musakhel",
        "Tiyar Essot",
        "Toisar",
        "Zimri Plaseen"
      ],
      "cities": [
        "Musakhel"
      ]
    },
    "Nasirabad": {
      "tehsils": [
        "Baba Kot",
        "Chattar",
        "Dera Murad Jamali",
        "Landhi",
        "Mir Hassan Khosa",
        "Tamboo"
      ],
      "cities": [
        "Dera Murad Jamali"
      ]
    },
    "North Dera Bugti": {
      "tehsils": [],
      "cities": []
    },
    "Nushki": {
      "tehsils": [
        "Dak",
        "Nushki"
      ],
      "cities": [
        "Nushki"
      ]
    },
    "Panjgur": {
      "tehsils": [
        "Gichk",
        "Gowargo",
        "Jaheen Parome",
        "Kag",
        "Panjgur"
      ],
      "cities": [
        "Chitkan",
        "Tasp",
        "Washbood"
      ]
    },
    "Pishin": {
      "tehsils": [
        "Barshore",
        "Bostan",
        "Hurram Zai",
        "Karezat",
        "Nana Sahib",
        "Pishin",
        "Saranan"
      ],
      "cities": [
        "Hurram Zai",
        "Khanozai",
        "Pishin",
        "Saranan"
      ]
    },
    "Quetta East": {
      "tehsils": [],
      "cities": [
        "Quetta"
      ]
    },
    "Quetta West": {
      "tehsils": [],
      "cities": [
        "Quetta"
      ]
    },
    "Sheerani": {
      "tehsils": [
        "Sherani"
      ],
      "cities": []
    },
    "Sibi": {
      "tehsils": [
        "Kot Mandai",
        "Lehri",
        "Sangan",
        "Sibi"
      ],
      "cities": [
        "Sibi"
      ]
    },
    "Sohbatpur": {
      "tehsils": [
        "Faridabad",
        "Hair Din",
        "Manjhipur",
        "Panhwar",
        "Saeed Muhammad Kanrani",
        "Sohbatpur"
      ],
      "cities": [
        "Sohbatpur"
      ]
    },
    "South Dera Bugti": {
      "tehsils": [],
      "cities": [
        "Dera Bugti",
        "Sui"
      ]
    },
    "Surab": {
      "tehsils": [
        "Dasht E Goran",
        "Gidder",
        "Shaheed Meharabad Zehri",
        "Surab"
      ],
      "cities": [
        "Surab"
      ]
    },
    "Tump": {
      "tehsils": [],
      "cities": []
    },
    "Usta Muhammad": {
      "tehsils": [],
      "cities": []
    },
    "Wadh": {
      "tehsils": [],
      "cities": []
    },
    "Washuk": {
      "tehsils": [
        "Besima",
        "Mashkhel",
        "Nag",
        "Shahoo Garhi",
        "Washuk"
      ],
      "cities": [
        "Washuk"
      ]
    },
    "Zhob": {
      "tehsils": [
        "Ashwat",
        "Kakar Khurasan",
        "Kashatoo",
        "Sambaza",
        "Zhob"
      ],
      "cities": [
        "Zhob"
      ]
    },
    "Ziarat": {
      "tehsils": [
        "Sinjawi",
        "Ziarat"
      ],
      "cities": [
        "Sinjawi",
        "Ziarat"
      ]
    }
  },
  "Khyber Pakhtunkhwa": {
    "Abbottabad": {
      "tehsils": [
        "Abbottabad",
        "Havelian",
        "Lora",
        "Lower Tanawal"
      ],
      "cities": [
        "Abbottabad",
        "Havelian",
        "Murree Gallies",
        "Nawan Shehr"
      ]
    },
    "Allai": {
      "tehsils": [],
      "cities": []
    },
    "Bajaur": {
      "tehsils": [
        "Bar Chamer Kand",
        "Barang",
        "Khar Bajaur",
        "Mamund",
        "Nawagai",
        "Salarzai",
        "Utman Khel"
      ],
      "cities": []
    },
    "Bannu": {
      "tehsils": [
        "Bakka Khel",
        "Bannu",
        "Domel",
        "Kakki",
        "Meryan",
        "Wazir"
      ],
      "cities": [
        "Bannu"
      ]
    },
    "Bar Swat": {
      "tehsils": [],
      "cities": []
    },
    "Batagram": {
      "tehsils": [
        "Allai",
        "Batagram"
      ],
      "cities": []
    },
    "Buner": {
      "tehsils": [
        "Chagharzai",
        "Daggar",
        "Gadezai",
        "Gagra",
        "Khado Khel",
        "Mandanr"
      ],
      "cities": []
    },
    "Central Dir": {
      "tehsils": [],
      "cities": []
    },
    "Charsadda": {
      "tehsils": [
        "Charsadda",
        "Shabqadar",
        "Tangi"
      ],
      "cities": [
        "Charsadda",
        "Shabqadar",
        "Tangi",
        "Utmanzai"
      ]
    },
    "Dera Ismail Khan": {
      "tehsils": [
        "Daraban",
        "Dera Ismail Khan",
        "Drazanda",
        "Kulachi",
        "Paharpur",
        "Paroa"
      ],
      "cities": []
    },
    "Hangu": {
      "tehsils": [
        "Hangu",
        "Tall"
      ],
      "cities": [
        "Doaba",
        "Hangu",
        "Tall"
      ]
    },
    "Haripur": {
      "tehsils": [
        "Ghazi",
        "Haripur",
        "Khanpur"
      ],
      "cities": [
        "Haripur",
        "Khalabat"
      ]
    },
    "Karak": {
      "tehsils": [
        "Banda Daud Shah",
        "Karak",
        "Takht-e-Nasrati"
      ],
      "cities": [
        "Karak"
      ]
    },
    "Khyber": {
      "tehsils": [
        "Bara",
        "Jamrud",
        "Landi Kotal",
        "Mulla Gori"
      ],
      "cities": [
        "Jamrud",
        "Landi Kotal"
      ]
    },
    "Kohat": {
      "tehsils": [
        "Darra Adam Khel",
        "Gumbat",
        "Kohat",
        "Lachi"
      ],
      "cities": [
        "Kohat",
        "Lachi",
        "Shakardara"
      ]
    },
    "Kolai-Palas": {
      "tehsils": [
        "Battaira",
        "Palas"
      ],
      "cities": []
    },
    "Kurram": {
      "tehsils": [
        "Central Kurram F.R",
        "Lower Kurram",
        "Upper Kurram"
      ],
      "cities": [
        "Parachinar",
        "Sadda"
      ]
    },
    "Lakki Marwat": {
      "tehsils": [
        "Bettani",
        "Ghazni Khel",
        "Lakki Marwat",
        "Sarai Naurang"
      ],
      "cities": []
    },
    "Lower Chitral": {
      "tehsils": [
        "Chitral",
        "Drosh"
      ],
      "cities": []
    },
    "Lower Dir": {
      "tehsils": [
        "Adenzai",
        "Lal Qila",
        "Samarbagh",
        "Temergara"
      ],
      "cities": [
        "Timargara"
      ]
    },
    "Lower Kohistan": {
      "tehsils": [
        "Bankand Ranolia",
        "Pattan"
      ],
      "cities": []
    },
    "Lower South Waziristan": {
      "tehsils": [],
      "cities": []
    },
    "Malakand": {
      "tehsils": [
        "Sam Rani Zai",
        "Swat Rani Zai"
      ],
      "cities": []
    },
    "Mansehra": {
      "tehsils": [
        "Baffa Pakhal",
        "Balakot",
        "Darband",
        "Mansehra",
        "Oghi"
      ],
      "cities": [
        "Baffa",
        "Mansehra"
      ]
    },
    "Mardan": {
      "tehsils": [
        "Ghari Kapoora",
        "Katlang",
        "Mardan",
        "Rustam",
        "Takht Bhai"
      ],
      "cities": [
        "Mardan",
        "Takht Bhai"
      ]
    },
    "Mohmand": {
      "tehsils": [
        "Ambar Utman Khel",
        "Halim Zai",
        "Pindiali",
        "Prang Ghar",
        "Safi",
        "Upper Mohmand",
        "Yake Ghund"
      ],
      "cities": []
    },
    "North Waziristan": {
      "tehsils": [
        "Datta Khel",
        "Dossali",
        "Gharyum",
        "Ghulam Khan",
        "Mir Ali",
        "Miran Shah",
        "Razmak",
        "Shewa",
        "Spinwam"
      ],
      "cities": []
    },
    "Nowshera": {
      "tehsils": [
        "Jehangira",
        "Nowshera",
        "Pabbi"
      ],
      "cities": [
        "Akora Khattak",
        "Amangarh",
        "Cherat",
        "Jehangira",
        "Nowshera",
        "Nowshera Kalan",
        "Pabbi",
        "Risalpur"
      ]
    },
    "Orakzai": {
      "tehsils": [
        "Central",
        "Ismail Zai",
        "Lower",
        "Upper"
      ],
      "cities": []
    },
    "Paharpur": {
      "tehsils": [],
      "cities": []
    },
    "Peshawar": {
      "tehsils": [
        "Badhber",
        "Cham Kani",
        "Hassan Khel",
        "Mathra",
        "Peshawar",
        "Pishta Khara",
        "Shah Alam"
      ],
      "cities": [
        "Peshawar",
        "Peshawar University"
      ]
    },
    "Shangla": {
      "tehsils": [
        "Alpuri",
        "Bisham",
        "Chakisar",
        "Martung",
        "Puran"
      ],
      "cities": []
    },
    "Swabi": {
      "tehsils": [
        "Lahor",
        "Razar",
        "Swabi",
        "Topi"
      ],
      "cities": [
        "Kernal Sher Killi",
        "Swabi",
        "Topi",
        "Tordher",
        "Zaida"
      ]
    },
    "Swat": {
      "tehsils": [
        "Babuzai",
        "Barikot",
        "Behrain",
        "Charbagh",
        "Kabal",
        "Khawazakhela",
        "Matta"
      ],
      "cities": [
        "Barri Kot",
        "Behrain",
        "Kabal",
        "Khawaza Khela",
        "Matta",
        "Mingora"
      ]
    },
    "Tank": {
      "tehsils": [
        "Jandola",
        "Tank"
      ],
      "cities": [
        "Tank"
      ]
    },
    "Tor Ghar": {
      "tehsils": [
        "Daur Mera",
        "Judba",
        "Khander"
      ],
      "cities": []
    },
    "Upper Chitral": {
      "tehsils": [
        "Mastuj"
      ],
      "cities": []
    },
    "Upper Dir": {
      "tehsils": [
        "Dir",
        "Larjum",
        "Sharingal",
        "Wari"
      ],
      "cities": [
        "Dir"
      ]
    },
    "Upper Kohistan": {
      "tehsils": [
        "Dassu",
        "Harban Bhasha",
        "Kandia",
        "Seo"
      ],
      "cities": []
    },
    "Upper South Waziristan": {
      "tehsils": [],
      "cities": []
    }
  }
}
