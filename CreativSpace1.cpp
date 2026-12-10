#include <iostream>
#include <vector>
#include <string>
#include <fstream>
#include <cstdlib>
#include <limits>

using namespace std;

struct Karya
{
    string username;
    string judul;
    string tanggal;
    string deskripsi;
    string namaFile;
};

vector<Karya> bacaSemuaCSV()
{
    vector<Karya> hasil;
    ifstream baca("CreativSpace Data.csv");
    string line;

    while (getline(baca, line))
    {
        if (line.empty())
            continue;

        vector<string> kolomData;
        string temp;

        for (char c : line)
        {
            if (c == ';')
            {
                kolomData.push_back(temp);
                temp.clear();
            }
            else
            {
                temp += c;
            }
        }
        kolomData.push_back(temp);

        if (kolomData.size() >= 5)
        {
            Karya k = {kolomData[0], kolomData[1], kolomData[2], kolomData[3], kolomData[4]};
            hasil.push_back(k);
        }
    }

    return hasil;
}

string perbaikiPath(string path)
{
    if (path.size() >= 2 && path.front() == '"' && path.back() == '"')
    {
        path = path.substr(1, path.size() - 2);
    }

    for (size_t i = 0; i < path.length(); i++)
    {
        if (path[i] == '\\')
        {
            path[i] = '/';
        }
    }
    return path;
}

void simpanCSV(const string &nama, const vector<Karya> &karyaUser)
{
    vector<Karya> semuaKarya;

    for (const auto &k : bacaSemuaCSV())
    {
        if (k.username != nama)
            semuaKarya.push_back(k);
    }

    for (const auto &k : karyaUser)
    {
        Karya item = k;
        item.username = nama;
        semuaKarya.push_back(item);
    }

    ofstream tulis("CreativSpace Data.csv");
    for (const auto &k : semuaKarya)
    {
        tulis << k.username << ";" << k.judul << ";" << k.tanggal << ";" << k.deskripsi << ";" << k.namaFile << "\n";
    }
    tulis.close();
}

int main()
{
    string nama;
    int pilihanMenu = 0;
    vector<Karya> daftarKarya;

    cout << "=========================================\n";
    cout << "   SELAMAT DATANG DI CREATIVSPACE        \n";
    cout << "=========================================\n";
    cout << "Silakan login menggunakan username\n";
    cout << "Masukkan Username Anda: ";
    getline(cin, nama);

    for (const auto &karya : bacaSemuaCSV())
    {
        if (karya.username == nama)
        {
            Karya karyaUser = karya;
            karyaUser.namaFile = perbaikiPath(karyaUser.namaFile);
            daftarKarya.push_back(karyaUser);
        }
    }

    int jumlahKarya = static_cast<int>(daftarKarya.size());
    if (jumlahKarya > 0)
    {
        cout << "\nSelamat datang kembali ^_^" << nama << "\n";
    }
    else
    {
        cout << "\nAkun berhasil dibuat. Selamat datang, " << nama << " <(^.^)>\n";
    }

    do
    {
        cout << "\n=========================================\n";
        cout << "       HALAMAN UTAMA - RUANG GALERI      \n";
        cout << "=========================================\n";
        cout << "Total Karya Tersimpan: " << jumlahKarya << "\n";
        cout << "1. Upload Karya Baru\n";
        cout << "2. Lihat Daftar & Detail Karya\n";
        cout << "3. Hapus Karya\n";
        cout << "4. Bagikan Galeri / Salin Link\n";
        cout << "5. Logout / Keluar Aplikasi\n";
        cout << "Pilih menu (1-5): ";

        if (!(cin >> pilihanMenu))
        {
            cin.clear();
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            cout << "\nInput harus berupa angka (1-5).\n";
            continue;
        }
        cout << "\n=========================================\n";

        switch (pilihanMenu)
        {
        case 1:
        {
            Karya karyaBaru;
            karyaBaru.username = nama;

            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            cout << "\n--- FORM UPLOAD KARYA ---\n";
            cout << "Lokasi File (Bungkus dengan tanda kutip): ";
            getline(cin, karyaBaru.namaFile);
            karyaBaru.namaFile = perbaikiPath(karyaBaru.namaFile);

            cout << "Masukkan Judul Karya               : ";
            getline(cin, karyaBaru.judul);
            cout << "Masukkan Tanggal Pembuatan         : ";
            getline(cin, karyaBaru.tanggal);
            cout << "Masukkan Deskripsi Karya           : ";
            getline(cin, karyaBaru.deskripsi);

            daftarKarya.push_back(karyaBaru);
            jumlahKarya = static_cast<int>(daftarKarya.size());

            simpanCSV(nama, daftarKarya);
            cout << "\n~Karya berhasil diunggah~(^.^)/*\n";
            break;
        }
        case 2:
        {
            if (daftarKarya.empty())
            {
                cout << "\n\nBelum ada karya...T_T\n";
            }
            else
            {
                cout << "\n\n--- DAFTAR KARYA ---\n";
                for (size_t i = 0; i < daftarKarya.size(); i++)
                {
                    cout << i + 1 << ". " << daftarKarya[i].judul << " (" << daftarKarya[i].tanggal << ")\n";
                }

                int pilihDetail;
                cout << "\nPilih nomor karya untuk melihat detail: ";
                cin >> pilihDetail;

                if (pilihDetail > 0 && pilihDetail <= jumlahKarya)
                {
                    int idx = pilihDetail - 1;
                    cout << "\n--- DETAIL KARYA ---\n";
                    cout << "Nama File Karya : " << daftarKarya[idx].namaFile << "\n";
                    cout << "Judul           : " << daftarKarya[idx].judul << "\n";
                    cout << "Tanggal         : " << daftarKarya[idx].tanggal << "\n";
                    cout << "Deskripsi       : " << daftarKarya[idx].deskripsi << "\n";

                    char bukaFoto;
                    cout << "\nApakah Anda ingin membuka file karya ini? (y/n): ";
                    cin >> bukaFoto;
                    if (bukaFoto == 'y' || bukaFoto == 'Y')
                    {
                        string command = "start \"\" \"" + daftarKarya[idx].namaFile + "\"";
                        system(command.c_str());
                    }
                }
                else
                {
                    cout << "\nPilihan tidak valid.\n";
                }
            }
            break;
        }
        case 3:
        {
            if (daftarKarya.empty())
            {
                cout << "\nBelum ada karya yang bisa dihapus.\n";
            }
            else
            {
                cout << "\n--- HAPUS KARYA ---\n";
                for (size_t i = 0; i < daftarKarya.size(); i++)
                {
                    cout << i + 1 << ". " << daftarKarya[i].judul << " (" << daftarKarya[i].tanggal << ")\n";
                }

                int pilihHapus;
                cout << "\nPilih nomor karya yang ingin dihapus (0 untuk batal): ";
                cin >> pilihHapus;

                if (pilihHapus == 0)
                {
                    cout << "\nPenghapusan dibatalkan.\n";
                }
                else if (pilihHapus > 0 && pilihHapus <= jumlahKarya)
                {
                    int idx = pilihHapus - 1;
                    string judulDihapus = daftarKarya[idx].judul;
                    daftarKarya.erase(daftarKarya.begin() + idx);
                    jumlahKarya = static_cast<int>(daftarKarya.size());

                    simpanCSV(nama, daftarKarya);
                    cout << "\nKarya \"" << judulDihapus << "\" berhasil dihapus dari galeri.\n";
                }
                else
                {
                    cout << "\nPilihan tidak valid.\n";
                }
            }
            break;
        }
        case 4:
        {
            cout << "\n--- HALAMAN BERBAGI ---\n";
            cout << "Link Galeri Anda: https://creativspace.com/" << nama << "\n";
            break;
        }
        case 5:
        {
            cout << "\nTerima kasih telah menggunakan CreativSpace. Anda telah keluar ^_^\n";
            break;
        }
        default:
        {
            cout << "\nPilihan tidak valid. Silakan pilih menu 1-5.\n";
            break;
        }
        }
    } while (pilihanMenu != 5);

    return 0;
}
