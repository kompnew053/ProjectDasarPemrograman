#include <iostream>
#include <vector>
#include <string>
#include <fstream>
#include <cstdlib>

using namespace std;

// \ menjadi / agar tidak error saat dibuka
string perbaikiPath(string path)
{
    for (size_t i = 0; i < path.length(); i++)
    {
        if (path[i] == '\\')
        {
            path[i] = '/';
        }
    }
    return path;
}

// Fungsi untuk menyimpan data ke file
void simpanKeFile(const string &nama, const vector<string> &NamaFile, const vector<string> &Judul, const vector<string> &Tanggal, const vector<string> &Deskripsi)
{
    string filename = nama + "_data.txt";
    if (outfile.is_open())
    ofstream outfile(filename);
    if (outfile.is_open())
    {
        outfile << NamaFile.size() << "\n";
        for (size_t i = 0; i < NamaFile.size(); i++)
        {
            outfile << NamaFile[i] << "\n";
            outfile << Judul[i] << "\n";
            outfile << Tanggal[i] << "\n";
            outfile << Deskripsi[i] << "\n";
        }
        outfile.close();
    }
}

int main()
{
    string nama;
    int pilihanMenu;

    vector<string> NamaFile;
    vector<string> Judul;
    vector<string> Tanggal;
    vector<string> Deskripsi;
    int jumlahKarya = 0;

    // Login
    cout << "=========================================\n";
    cout << "   SELAMAT DATANG DI CREATIVSPACE        \n";
    cout << "=========================================\n";
    cout << "Silakan login menggunakan username\n";
    cout << "Masukkan Username Anda: ";
    getline(cin, nama);

    // Cek dan Muat Data Lama (Jika file username tersebut sudah ada di komputer)
    string filename = nama + "_data.txt";
    ifstream infile(filename);
    if (infile.is_open())
    {
        string countStr;
        if (getline(infile, countStr))
        {
            jumlahKarya = stoi(countStr);
            for (int i = 0; i < jumlahKarya; i++)
            {
                string f, j, t, d;
                getline(infile, f);
                getline(infile, j);
                getline(infile, t);
                getline(infile, d);

                NamaFile.push_back(f);
                Judul.push_back(j);
                Tanggal.push_back(t);
                Deskripsi.push_back(d);
            }
        }
        infile.close();
        jumlahKarya = static_cast<int>(NamaFile.size());
        cout << "\nSelamat datang kembali " << nama << "\n";
    }
    else
    {
        cout << "\nSelamat datang, " << nama << " (Akun baru).\n";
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
        cin >> pilihanMenu;

        switch (pilihanMenu)
        {
        case 1:
        {
            string tempNamaFile, tempJudul, tempTanggal, tempDeskripsi;
            cin.ignore();
            cout << "\n--- FORM UPLOAD KARYA ---\n";
            cout << "Masukkan Nama/Path File Karya (sertakan kutip jika perlu): ";
            getline(cin, tempNamaFile);

            // Ubah \ menjadi / agar path aman dibaca Windows
            tempNamaFile = perbaikiPath(tempNamaFile);

            cout << "Masukkan Judul Karya               : ";
            getline(cin, tempJudul);
            cout << "Masukkan Tanggal Pembuatan         : ";
            getline(cin, tempTanggal);
            cout << "Masukkan Deskripsi Karya           : ";
            getline(cin, tempDeskripsi);

            NamaFile.push_back(tempNamaFile);
            Judul.push_back(tempJudul);
            Tanggal.push_back(tempTanggal);
            Deskripsi.push_back(tempDeskripsi);
            jumlahKarya = static_cast<int>(NamaFile.size());

            simpanKeFile(nama, NamaFile, Judul, Tanggal, Deskripsi);
            cout << "\nKarya berhasil diunggah dan disimpan ke komputer!\n";
            break;
        }
        case 2:
        {
            if (NamaFile.empty())
            {
                cout << "\n\nBelum ada karya...\n";
            }
            else
            {
                cout << "\n\n--- DAFTAR KARYA ---\n";
                for (size_t i = 0; i < NamaFile.size(); i++)
                {
                    cout << i + 1 << ". " << Judul[i] << " (" << Tanggal[i] << ")\n";
                }

                int pilihDetail;
                cout << "\nPilih nomor karya untuk melihat detail: ";
                cin >> pilihDetail;

                if (pilihDetail > 0 && pilihDetail <= jumlahKarya)
                {
                    int idx = pilihDetail - 1;
                    cout << "\n--- DETAIL KARYA ---\n";
                    cout << "Nama File Karya : " << NamaFile[idx] << "\n";
                    cout << "Judul           : " << Judul[idx] << "\n";
                    cout << "Tanggal         : " << Tanggal[idx] << "\n";
                    cout << "Deskripsi       : " << Deskripsi[idx] << "\n";

                    // Membuka file sesuai input pengguna (yang sudah memakai tanda kutip sendiri)
                    char bukaFoto;
                    cout << "\nApakah Anda ingin membuka file karya ini? (y/n): ";
                    cin >> bukaFoto;
                    if (bukaFoto == 'y' || bukaFoto == 'Y')
                    {
                        string command = "start \"\" " + NamaFile[idx];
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
            if (NamaFile.empty())
            {
                cout << "\nBelum ada karya yang bisa dihapus.\n";
            }
            else
            {
                cout << "\n--- HAPUS KARYA ---\n";
                for (size_t i = 0; i < NamaFile.size(); i++)
                {
                    cout << i + 1 << ". " << Judul[i] << " (" << Tanggal[i] << ")\n";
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
                    string judulDihapus = Judul[idx];

                    NamaFile.erase(NamaFile.begin() + idx);
                    Judul.erase(Judul.begin() + idx);
                    Tanggal.erase(Tanggal.begin() + idx);
                    Deskripsi.erase(Deskripsi.begin() + idx);
                    jumlahKarya = static_cast<int>(NamaFile.size());

                    simpanKeFile(nama, NamaFile, Judul, Tanggal, Deskripsi);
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
            cout << "Link Galeri Anda: https://creativspace.web/" << nama << "\n";
            break;
        }
        case 5:
        {
            cout << "\nTerima kasih telah menggunakan CreativSpace. Anda telah keluar.\n";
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